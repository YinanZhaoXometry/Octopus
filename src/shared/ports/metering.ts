import { createHash } from "node:crypto";
import { ulid } from "ulidx";
import type { Db } from "../db/connection";
import { envInt, envStr, localDate } from "../platform/env";
import type { EmbeddingTransport, LlmTransport, TokenUsage } from "./transport";

/**
 * 唯一计量与回执端口接缝（AD-3 / AD-5 / AD-7 / AD-16）：
 * - 全仓 `usage_log`（INSERT）与 `llm_receipts`（INSERT / UPDATE）的唯一写者；
 * - 日预算 `LLM_DAILY_TOKEN_BUDGET` 仅统计当日（LOCAL_TZ）LLM 调用（evaluate / backfill / meta）；
 * - 业务模块只接收 `MeteredLlmPort` / `MeteredEmbeddingPort` 或只读查询 `isLlmBudgetPaused`。
 */

export type LlmCaller = "evaluate" | "backfill" | "meta";
export type AttemptTag = "a0" | "a1" | "rs";

export interface DirectCompleteRequest {
  caller: LlmCaller;
  roleId: string | null;
  system: string;
  user: string;
  now: string;
  receipt?: undefined;
}

export interface ReceiptCompleteRequest {
  caller: "evaluate" | "backfill";
  roleId: string;
  system: string;
  user: string;
  now: string;
  receipt: {
    promptVersion: string;
    attemptTag: AttemptTag;
    retryUnknown?: boolean;
  };
}

export type CompleteRequest = DirectCompleteRequest | ReceiptCompleteRequest;

export type ReceiptedLlmOutcome =
  | { outcome: "ok"; text: string; usage: TokenUsage; cached: boolean }
  | { outcome: "skipped" }
  | { outcome: "unknown" };

export interface MeteredLlmPort {
  complete(req: DirectCompleteRequest): Promise<{ text: string; usage: TokenUsage }>;
  complete(req: ReceiptCompleteRequest): Promise<ReceiptedLlmOutcome>;
}

export interface MeteredEmbeddingPort {
  embedBatch(req: { texts: readonly string[]; now: string }): Promise<{
    vectors: number[][];
    usage: TokenUsage;
  }>;
}

export class BudgetPaused extends Error {
  constructor() {
    super("预算触顶：LLM 调用暂停，次日 00:00（LOCAL_TZ）自动恢复（FR-23）");
    this.name = "BudgetPaused";
  }
}

export function isLlmBudgetPaused(db: Db, nowIso: string): boolean {
  const tz = envStr("LOCAL_TZ", "Asia/Shanghai");
  const budget = envInt("LLM_DAILY_TOKEN_BUDGET", 1_000_000);
  const today = localDate(nowIso, tz);
  const horizon = new Date(new Date(nowIso).getTime() - 48 * 3600_000).toISOString();
  const rows = db
    .prepare(
      `SELECT input_tokens, output_tokens, created_at FROM usage_log
       WHERE created_at >= ? AND caller IN ('evaluate', 'backfill', 'meta')`,
    )
    .all(horizon) as Array<{
    input_tokens: number;
    output_tokens: number;
    created_at: string;
  }>;
  const used = rows
    .filter((r) => localDate(r.created_at, tz) === today)
    .reduce((sum, r) => sum + r.input_tokens + r.output_tokens, 0);
  return used >= budget;
}

function appendUsage(
  db: Db,
  row: {
    caller: LlmCaller | "aggregate";
    roleId: string | null;
    model: string;
    usage: TokenUsage;
    now: string;
  },
): void {
  db.prepare(
    "INSERT INTO usage_log (id, caller, role_id, model, input_tokens, output_tokens, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
  ).run(
    ulid(),
    row.caller,
    row.roleId,
    row.model,
    row.usage.inputTokens,
    row.usage.outputTokens,
    row.now,
  );
}

const RECEIPT_PENDING_STALE_MS = 30 * 60 * 1000;

function buildReceiptKey(
  roleId: string,
  promptVersion: string,
  system: string,
  user: string,
  attemptTag: AttemptTag,
): string {
  const hash = createHash("sha256").update(system + user).digest("hex");
  return `evaluate:${roleId}:${promptVersion}:${hash}:${attemptTag}`;
}

export function createMeteredLlm(db: Db, transport: LlmTransport): MeteredLlmPort {
  const commitReceiptSuccess = db.transaction(
    (args: {
      receiptId: string;
      caller: "evaluate" | "backfill";
      roleId: string;
      model: string;
      text: string;
      usage: TokenUsage;
      now: string;
    }) => {
      appendUsage(db, {
        caller: args.caller,
        roleId: args.roleId,
        model: args.model,
        usage: args.usage,
        now: args.now,
      });
      db.prepare(
        "UPDATE llm_receipts SET status='completed', response_text=?, input_tokens=?, output_tokens=?, completed_at=? WHERE id=?",
      ).run(args.text, args.usage.inputTokens, args.usage.outputTokens, args.now, args.receiptId);
    },
  );

  async function complete(req: DirectCompleteRequest): Promise<{ text: string; usage: TokenUsage }>;
  async function complete(req: ReceiptCompleteRequest): Promise<ReceiptedLlmOutcome>;
  async function complete(
    req: CompleteRequest,
  ): Promise<{ text: string; usage: TokenUsage } | ReceiptedLlmOutcome> {
    if (!req.receipt) {
      if (isLlmBudgetPaused(db, req.now)) throw new BudgetPaused();
      const res = await transport.chat({ system: req.system, user: req.user });
      appendUsage(db, {
        caller: req.caller,
        roleId: req.roleId,
        model: transport.model,
        usage: res.usage,
        now: req.now,
      });
      return res;
    }

    const key = buildReceiptKey(
      req.roleId,
      req.receipt.promptVersion,
      req.system,
      req.user,
      req.receipt.attemptTag,
    );
    const existing = db
      .prepare(
        "SELECT id, status, response_text, input_tokens, output_tokens, created_at FROM llm_receipts WHERE logic_key = ?",
      )
      .get(key) as
      | {
          id: string;
          status: string;
          response_text: string | null;
          input_tokens: number;
          output_tokens: number;
          created_at: string;
        }
      | undefined;

    if (existing) {
      if (existing.status === "completed") {
        return {
          outcome: "ok",
          text: existing.response_text ?? "",
          usage: { inputTokens: existing.input_tokens, outputTokens: existing.output_tokens },
          cached: true,
        };
      }
      if (existing.status === "pending") {
        const stale =
          new Date(req.now).getTime() - new Date(existing.created_at).getTime() >=
          RECEIPT_PENDING_STALE_MS;
        if (!stale) return { outcome: "skipped" };
        if (!req.receipt.retryUnknown) {
          db.prepare("UPDATE llm_receipts SET status='unknown', completed_at=? WHERE id=?").run(
            req.now,
            existing.id,
          );
          return { outcome: "unknown" };
        }
      } else if (existing.status === "unknown" && !req.receipt.retryUnknown) {
        return { outcome: "unknown" };
      }
    }

    if (isLlmBudgetPaused(db, req.now)) throw new BudgetPaused();

    const receiptId = existing?.id ?? ulid();
    if (!existing) {
      db.prepare(
        "INSERT INTO llm_receipts (id, logic_key, caller, role_id, prompt_version, status, model, created_at) VALUES (?, ?, 'evaluate', ?, ?, 'pending', ?, ?)",
      ).run(
        receiptId,
        key,
        req.roleId,
        req.receipt.promptVersion,
        transport.model,
        req.now,
      );
    } else {
      db.prepare(
        "UPDATE llm_receipts SET status='pending', model=?, created_at=?, completed_at=NULL WHERE id=?",
      ).run(transport.model, req.now, receiptId);
    }

    let res: { text: string; usage: TokenUsage };
    try {
      res = await transport.chat({ system: req.system, user: req.user });
    } catch {
      db.prepare("UPDATE llm_receipts SET status='unknown', completed_at=? WHERE id=?").run(
        req.now,
        receiptId,
      );
      return { outcome: "unknown" };
    }

    commitReceiptSuccess({
      receiptId,
      caller: req.caller,
      roleId: req.roleId,
      model: transport.model,
      text: res.text,
      usage: res.usage,
      now: req.now,
    });
    return { outcome: "ok", text: res.text, usage: res.usage, cached: false };
  }

  return { complete };
}

const EMBED_TEXT_TRUNCATE = 4000;

export function createMeteredEmbedding(
  db: Db,
  transport: EmbeddingTransport,
): MeteredEmbeddingPort {
  return {
    async embedBatch(req) {
      if (req.texts.length === 0) {
        return { vectors: [], usage: { inputTokens: 0, outputTokens: 0 } };
      }
      const truncated = req.texts.map((t) => t.slice(0, EMBED_TEXT_TRUNCATE));
      const res = await transport.embedMany(truncated);
      appendUsage(db, {
        caller: "aggregate",
        roleId: null,
        model: transport.model,
        usage: res.usage,
        now: req.now,
      });
      return res;
    },
  };
}
