import type { Db } from "../../shared/db/connection";
import { BudgetPaused, type MeteredLlmPort } from "../../shared/ports";
import { logEvent } from "../../shared/platform/log";
import { enqueue } from "./jobs";
import { evaluateOne } from "./evaluator";
import type { JobRow } from "./jobs";

/**
 * 评估 job 编排（FR-21~24 / FR-12~14）：
 * - evaluate.item：payload {itemId, roleId}——装载由入队侧（fan-out 只装活跃幕僚）保证；
 * - evaluate.backfill：payload {roleId, since}——范围=发现 ∈ since(now-24h) 的全部情报；
 *   回执复用使重复评估零 LLM 成本；单 job 内逐条评估、job 完成即原子（AD-12：LLM 永在事务外）；
 * - 预算触顶（BudgetPaused）→ job 退回 pending（租约清空），次日窗口自然恢复（FR-23）。
 * 推送不在此处：AD-13 属通知阶段（epic-5）；origin=backfill 天然不满足其 realtime 判据。
 */

export interface EvaluateRunResult {
  evaluated: number;
  failed: number;
  filtered: number;
}

async function loadRole(db: Db, roleId: string) {
  return db.prepare("SELECT id, compiled_system_prompt, prompt_version, noise_keywords FROM roles WHERE id = ? AND is_active = 1").get(roleId) as
    | { id: string; compiled_system_prompt: string; prompt_version: string; noise_keywords: string }
    | undefined;
}

export async function runEvaluateJob(
  db: Db,
  job: JobRow,
  llm: MeteredLlmPort,
  now: string,
  deps: { channels?: import("../../shared/ports/push").PushPort[] } = {},
): Promise<EvaluateRunResult> {
  const payload = JSON.parse(job.payload ?? "{}") as {
    itemId?: string;
    roleId?: string;
    since?: string;
    manual?: boolean;
  };
  const out: EvaluateRunResult = { evaluated: 0, failed: 0, filtered: 0 };

  const evalOne = async (itemId: string, roleId: string): Promise<boolean> => {
    const role = await loadRole(db, roleId);
    if (!role) return false; // 归档/不存在：跳过（FR-21 归档零成本）
    const item = db.prepare("SELECT id, title, body_clean FROM items WHERE id = ?").get(itemId) as
      | { id: string; title: string; body_clean: string | null }
      | undefined;
    if (!item) return false;
    const r = await evaluateOne(db, {
      llm,
      role: {
        id: role.id,
        compiledPrompt: role.compiled_system_prompt,
        promptVersion: role.prompt_version,
        noiseKeywords: role.noise_keywords ?? "",
      },
      item: { id: item.id, title: item.title, body: item.body_clean },
      origin: job.type === "evaluate.backfill" ? "backfill" : "realtime",
      retryUnknown: Boolean(payload.manual),
      now,
    });
    if (r.state === "scored" && r.score !== undefined && r.score >= 4) {
      // AD-13 通知阶段：realtime≥4 → 判据链（首达/活跃/免打扰）；backfill 不进
      const { notifyScored } = await import("./notify");
      await notifyScored(db, {
        channels: deps.channels ?? [],
        roleId,
        itemId: item.id,
        origin: job.type === "evaluate.backfill" ? "backfill" : "realtime",
        score: r.score,
        actionNote: (db.prepare("SELECT action_note FROM evaluations WHERE item_id=? AND role_id=?").get(item.id, roleId) as any)?.action_note ?? "",
        now,
      });
    }
    if (r.state === "scored") out.evaluated += 1;
    else if (r.state === "filtered") out.filtered += 1;
    else if (r.state === "failed") out.failed += 1;
    return true;
  };

  try {
    if (job.type === "evaluate.item" && payload.itemId && payload.roleId) {
      await evalOne(payload.itemId, payload.roleId);
    } else if (job.type === "evaluate.backfill" && payload.roleId) {
      const since = payload.since ?? new Date(new Date(now).getTime() - 24 * 3600_000).toISOString();
      const items = db
        .prepare("SELECT id FROM items WHERE created_at >= ? AND archived_on_arrival = 0 ORDER BY created_at")
        .all(since) as Array<{ id: string }>;
      for (const it of items) {
        await evalOne(it.id, payload.roleId);
      }
    }
  } catch (e) {
    if (e instanceof BudgetPaused) {
      // FR-23：暂停 ≠ 失败——退回 pending（清租约），次日窗口自然恢复
      db.prepare("UPDATE jobs SET status='pending', claimed_at=NULL WHERE id=?").run(job.id);
      logEvent({ module: "pipeline", stage: "evaluate.paused", jobId: job.id, detail: "预算触顶，次日续跑" });
      return out;
    }
    throw e;
  }

  logEvent({
    module: "pipeline",
    stage: "evaluate.tick",
    jobId: job.id,
    type: job.type,
    evaluated: out.evaluated,
    filtered: out.filtered,
    failed: out.failed,
  });
  return out;
}

/** fan-out（fetch 聚合后调用）：活跃幕僚 × 本 tick 产出的 items → evaluate.item（FR-21）。 */
export function fanOutEvaluations(db: Db, itemIds: string[], now: string): number {
  const roles = db.prepare("SELECT id FROM roles WHERE is_active = 1").all() as Array<{ id: string }>;
  let n = 0;
  for (const itemId of itemIds) {
    for (const role of roles) {
      const r = enqueue(db, {
        type: "evaluate.item",
        dedupeKey: `eval:${itemId}:${role.id}`,
        payload: { itemId, roleId: role.id },
        now,
      });
      if (r.queued) n += 1;
    }
  }
  return n;
}
