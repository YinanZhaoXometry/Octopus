import { createHash } from "node:crypto";
import { ulid } from "ulidx";
import { z } from "zod";
import type { Db } from "../../shared/db/connection";
import { envInt, envStr, localDate } from "../../shared/platform/env";
import type { LlmPort } from "../../shared/ports/llm";

/**
 * 评估组装器（AD-4 单一组装器）+ 评估单例（FR-21~24）。
 * 粗筛先行（FR-23，零调用）；数据位截断 4000 字、正文只作数据；输出 Zod 强校验，
 * 失败重试一次（FR-22）；边界重采样（首采 ∈{3,4} → 二采独立回执键，存 floor(mean)）；
 * 回执层（AD-7）：completed 命中复用零成本、pending 新鲜跳过、超 30 分钟视同 unknown
 * 不自动重发（记 failed 等人工重评）、供应商拒收 failed 可重试；
 * 预算（FR-23）：LOCAL_TZ 日窗 usage_log 求和 vs LLM_DAILY_TOKEN_BUDGET，触顶抛 BudgetPaused
 * ——job 侧退回 pending，次日窗口自然恢复。
 */

const BODY_TRUNCATE = 4000;
const ACTION_NOTE_MAX = 40;
const RECEIPT_PENDING_STALE_MS = 30 * 60 * 1000;

export const EvaluationOutput = z.object({
  score: z.number().int().min(1).max(5),
  action_note: z.string(),
});

export class BudgetPaused extends Error {
  constructor() {
    super("预算触顶：评估暂停，次日 00:00（LOCAL_TZ）自动恢复（FR-23）");
  }
}

export interface EvaluateTarget {
  id: string;
  compiledPrompt: string;
  promptVersion: string;
  noiseKeywords: string;
}

/** 组装（AD-4）：system=幕僚指令位；user=数据位（标题+截断正文），模板固定。 */
export function buildEvaluateInput(item: { title: string; body?: string | null }): { system: string; user: string } {
  const body = (item.body ?? "").slice(0, BODY_TRUNCATE);
  return { system: "", user: `标题：${item.title}\n正文：${body}` };
}

function logicKey(roleId: string, promptVersion: string, input: { system: string; user: string }, attemptTag: string): string {
  const hash = createHash("sha256").update(input.system + input.user).digest("hex");
  return `evaluate:${roleId}:${promptVersion}:${hash}:${attemptTag}`;
}

function parseOutput(text: string): z.infer<typeof EvaluationOutput> {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  return EvaluationOutput.parse(JSON.parse((fenced ? fenced[1] : text).trim()));
}

/** 当日（LOCAL_TZ）已用 tokens：近 48h 行按本地日期过滤求和（行数少，js 侧过滤足够准）。 */
export function tokensToday(db: Db, nowIso: string): number {
  const tz = envStr("LOCAL_TZ", "Asia/Shanghai");
  const budget = envInt("LLM_DAILY_TOKEN_BUDGET", 1_000_000);
  const today = localDate(nowIso, tz);
  const rows = db
    .prepare("SELECT input_tokens, output_tokens, created_at FROM usage_log WHERE created_at >= ?")
    .all(new Date(new Date(nowIso).getTime() - 48 * 3600_000).toISOString()) as Array<{
    input_tokens: number;
    output_tokens: number;
    created_at: string;
  }>;
  const used = rows
    .filter((r) => localDate(r.created_at, tz) === today)
    .reduce((s, r) => s + r.input_tokens + r.output_tokens, 0);
  return budget - used; // 剩余额度
}

export function budgetExceeded(db: Db, nowIso: string): boolean {
  return tokensToday(db, nowIso) <= 0;
}

function upsertEvaluation(
  db: Db,
  args: {
    itemId: string;
    roleId: string;
    state: "scored" | "filtered" | "failed";
    score?: number | null;
    actionNote?: string | null;
    origin: "realtime" | "backfill";
    promptVersion: string;
    now: string;
  },
): void {
  db.prepare(
    `INSERT INTO evaluations (item_id, role_id, state, score, action_note, origin, prompt_version, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(item_id, role_id) DO UPDATE SET
       state=excluded.state, score=excluded.score, action_note=excluded.action_note,
       origin=excluded.origin, prompt_version=excluded.prompt_version, updated_at=excluded.updated_at`,
  ).run(
    args.itemId,
    args.roleId,
    args.state,
    args.score ?? null,
    args.actionNote ?? null,
    args.origin,
    args.promptVersion,
    args.now,
    args.now,
  );
}

export interface EvaluateResult {
  state: "scored" | "filtered" | "failed" | "skipped";
  score?: number;
}

export async function evaluateOne(
  db: Db,
  deps: {
    llm: LlmPort & { model?: string };
    role: EvaluateTarget;
    item: { id: string; title: string; body?: string | null };
    origin: "realtime" | "backfill";
    now: string;
  },
): Promise<EvaluateResult> {
  // 粗筛先行（FR-23）：词表命中 → 显式 filtered，零调用
  const keywords = deps.role.noiseKeywords.split("\n").map((k) => k.trim()).filter(Boolean);
  const haystack = `${deps.item.title}\n${deps.item.body ?? ""}`;
  if (keywords.some((k) => haystack.includes(k))) {
    upsertEvaluation(db, {
      itemId: deps.item.id, roleId: deps.role.id, state: "filtered",
      origin: deps.origin, promptVersion: deps.role.promptVersion, now: deps.now,
    });
    return { state: "filtered" };
  }

  if (budgetExceeded(db, deps.now)) throw new BudgetPaused();

  const model = deps.llm.model ?? "unknown";
  class Skipped {}
  class UnknownSignal {}

  const callOnce = async (
    attemptTag: string,
    input: { system: string; user: string },
  ): Promise<{ text: string; usage: { inputTokens: number; outputTokens: number } }> => {
    const key = logicKey(deps.role.id, deps.role.promptVersion, input, attemptTag);
    const existing = db.prepare("SELECT * FROM llm_receipts WHERE logic_key = ?").get(key) as any;
    if (existing) {
      if (existing.status === "completed") {
        // 同输入重跑零成本（AD-7）
        return { text: existing.response_text, usage: { inputTokens: existing.input_tokens, outputTokens: existing.output_tokens } };
      }
      if (existing.status === "pending") {
        const stale = new Date(deps.now).getTime() - new Date(existing.created_at).getTime() >= RECEIPT_PENDING_STALE_MS;
        if (stale) throw new UnknownSignal(); // ≈unknown：不自动重发（AD-7）
        throw new Skipped(); // 新鲜 pending：立即中止本条评估（job 侧按完成处理）
      }
      // failed（供应商拒收）→ 允许重试覆盖同键
    }
    const receiptId = existing?.id ?? ulid();
    if (!existing) {
      db.prepare(
        "INSERT INTO llm_receipts (id, logic_key, caller, role_id, prompt_version, status, model, created_at) VALUES (?, ?, 'evaluate', ?, ?, 'pending', ?, ?)",
      ).run(receiptId, key, deps.role.id, deps.role.promptVersion, model, deps.now);
    }
    let r;
    try {
      r = await deps.llm.chat(input);
    } catch (e) {
      // 传输层异常（超时/网络）：结果不明 ≠ 失败——标记 unknown，不自动重发（AD-7）
      db.prepare("UPDATE llm_receipts SET status='unknown', completed_at=? WHERE id=?").run(deps.now, receiptId);
      throw new UnknownSignal();
    }
    // usage 台账（AD-7，append-only）
    db.prepare(
      "INSERT INTO usage_log (id, caller, role_id, model, input_tokens, output_tokens, created_at) VALUES (?, 'evaluate', ?, ?, ?, ?, ?)",
    ).run(ulid(), deps.role.id, model, r.usage.inputTokens, r.usage.outputTokens, deps.now);
    db.prepare(
      "UPDATE llm_receipts SET status='completed', response_text=?, input_tokens=?, output_tokens=?, completed_at=? WHERE id=?",
    ).run(r.text, r.usage.inputTokens, r.usage.outputTokens, deps.now, receiptId);
    return r;
  };

  const input = { ...buildEvaluateInput(deps.item), system: deps.role.compiledPrompt };

  type Attempt =
    | { kind: "parsed"; out: z.infer<typeof EvaluationOutput> }
    | { kind: "invalid" }
    | { kind: "skipped" }
    | { kind: "unknown" };
  const attempt = async (tag: string): Promise<Attempt> => {
    let r;
    try {
      r = await callOnce(tag, input);
    } catch (e) {
      if (e instanceof Skipped) return { kind: "skipped" };
      if (e instanceof UnknownSignal) return { kind: "unknown" };
      throw e;
    }
    try {
      const out = parseOutput(r.text);
      return { kind: "parsed", out: { ...out, action_note: out.action_note.slice(0, ACTION_NOTE_MAX) } };
    } catch {
      return { kind: "invalid" };
    }
  };

  // 首采（失败重试一次，FR-22）；skipped/unknown 立即中止不换标签补枪
  let out: z.infer<typeof EvaluationOutput> | null = null;
  let terminal: "skipped" | "unknown" | null = null;
  for (let attemptNo = 0; attemptNo < 2; attemptNo++) {
    const res = await attempt(`a${attemptNo}`);
    if (res.kind === "parsed") {
      out = res.out;
      break;
    }
    if (res.kind === "skipped") return { state: "skipped" };
    if (res.kind === "unknown") {
      terminal = "unknown";
      break;
    }
  }
  if (terminal) {
    upsertEvaluation(db, {
      itemId: deps.item.id, roleId: deps.role.id, state: "failed",
      origin: deps.origin, promptVersion: deps.role.promptVersion, now: deps.now,
    });
    return { state: "failed" };
  }

  // 边界重采样（FR-22）：首采 ∈{3,4} → 独立二采（不同回执键）
  if (out && (out.score === 3 || out.score === 4)) {
    const second = await attempt("rs");
    if (second.kind === "parsed") {
      const mean = (out.score + second.out.score) / 2;
      out = { score: Math.floor(mean), action_note: out.action_note };
    }
    // 二采 invalid/unknown：首采即定（unknown 不自动重发，AD-7）
  }

  if (!out) {
    upsertEvaluation(db, {
      itemId: deps.item.id, roleId: deps.role.id, state: "failed",
      origin: deps.origin, promptVersion: deps.role.promptVersion, now: deps.now,
    });
    return { state: "failed" };
  }

  upsertEvaluation(db, {
    itemId: deps.item.id, roleId: deps.role.id, state: "scored",
    score: out.score, actionNote: out.action_note,
    origin: deps.origin, promptVersion: deps.role.promptVersion, now: deps.now,
  });
  return { state: "scored", score: out.score };
}
