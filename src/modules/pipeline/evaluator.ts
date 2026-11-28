import { z } from "zod";
import type { Db } from "../../shared/db/connection";
import { BudgetPaused, type AttemptTag, type MeteredLlmPort } from "../../shared/ports";

export { BudgetPaused };

/**
 * 评估组装器（AD-4 单一组装器）+ 评估单例（FR-21~24）。
 * 粗筛先行（FR-23，零调用）；数据位截断 4000 字、正文只作数据；输出 Zod 强校验，
 * 失败重试一次（FR-22）；边界重采样（首采 ∈{3,4} → 二采独立回执键，存 floor(mean)）；
 * 计量、日预算与回执生命周期全部下沉至 `shared/ports/metering`（AD-3 / AD-7）。
 */

const BODY_TRUNCATE = 4000;
const ACTION_NOTE_MAX = 40;

export const EvaluationOutput = z.object({
  score: z.number().int().min(1).max(5),
  action_note: z.string(),
});

export interface EvaluateTarget {
  id: string;
  compiledPrompt: string;
  promptVersion: string;
  noiseKeywords: string;
}

/** 组装（AD-4）：system=幕僚指令位；user=数据位（标题+截断正文），模板固定。 */
export function buildEvaluateInput(item: { title: string; body?: string | null }): {
  system: string;
  user: string;
} {
  const body = (item.body ?? "").slice(0, BODY_TRUNCATE);
  return { system: "", user: `标题：${item.title}\n正文：${body}` };
}

function parseOutput(text: string): z.infer<typeof EvaluationOutput> {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  return EvaluationOutput.parse(JSON.parse((fenced ? fenced[1]! : text).trim()));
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
    llm: MeteredLlmPort;
    role: EvaluateTarget;
    item: { id: string; title: string; body?: string | null };
    origin: "realtime" | "backfill";
    retryUnknown?: boolean;
    now: string;
  },
): Promise<EvaluateResult> {
  // 粗筛先行（FR-23）：词表命中 → 显式 filtered，零调用
  const keywords = deps.role.noiseKeywords
    .split("\n")
    .map((k) => k.trim())
    .filter(Boolean);
  const haystack = `${deps.item.title}\n${deps.item.body ?? ""}`;
  if (keywords.some((k) => haystack.includes(k))) {
    upsertEvaluation(db, {
      itemId: deps.item.id,
      roleId: deps.role.id,
      state: "filtered",
      origin: deps.origin,
      promptVersion: deps.role.promptVersion,
      now: deps.now,
    });
    return { state: "filtered" };
  }

  const input = { ...buildEvaluateInput(deps.item), system: deps.role.compiledPrompt };
  const caller = deps.origin === "backfill" ? "backfill" : "evaluate";

  type Attempt =
    | { kind: "parsed"; out: z.infer<typeof EvaluationOutput> }
    | { kind: "invalid" }
    | { kind: "skipped" }
    | { kind: "unknown" };

  const attempt = async (tag: AttemptTag): Promise<Attempt> => {
    const r = await deps.llm.complete({
      caller,
      roleId: deps.role.id,
      system: input.system,
      user: input.user,
      now: deps.now,
      receipt: {
        promptVersion: deps.role.promptVersion,
        attemptTag: tag,
        retryUnknown: deps.retryUnknown,
      },
    });
    if (r.outcome !== "ok") return { kind: r.outcome };
    try {
      const out = parseOutput(r.text);
      return { kind: "parsed", out: { ...out, action_note: out.action_note.slice(0, ACTION_NOTE_MAX) } };
    } catch {
      return { kind: "invalid" };
    }
  };

  // 首采（失败重试一次，FR-22）；skipped/unknown 立即中止不换标签补枪
  let out: z.infer<typeof EvaluationOutput> | null = null;
  let terminal: "unknown" | null = null;
  for (const tag of ["a0", "a1"] as const) {
    const res = await attempt(tag);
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
      itemId: deps.item.id,
      roleId: deps.role.id,
      state: "failed",
      origin: deps.origin,
      promptVersion: deps.role.promptVersion,
      now: deps.now,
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
      itemId: deps.item.id,
      roleId: deps.role.id,
      state: "failed",
      origin: deps.origin,
      promptVersion: deps.role.promptVersion,
      now: deps.now,
    });
    return { state: "failed" };
  }

  upsertEvaluation(db, {
    itemId: deps.item.id,
    roleId: deps.role.id,
    state: "scored",
    score: out.score,
    actionNote: out.action_note,
    origin: deps.origin,
    promptVersion: deps.role.promptVersion,
    now: deps.now,
  });
  return { state: "scored", score: out.score };
}
