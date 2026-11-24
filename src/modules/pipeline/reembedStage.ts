import { ulid } from "ulidx";
import { ensureVec, vecInsert } from "../../shared/db/vec";
import { logEvent } from "../../shared/platform/log";
import type { Db } from "../../shared/db/connection";
import type { EmbeddingPort } from "../../shared/ports/embedding";

/**
 * aggregate.reembed（epic-7 票 02）：扫 embedding IS NULL 的非归档 items 批量重嵌——
 * 429 期聚合降级条目（1:1 无向量）的自愈闭环。块失败跳过该批继续（部分进度 OK，下次/手动再来）；
 * 已补算不重嵌（幂等）；items_vec 镜像同步（KNN 可见，与聚合建条同路径）；usage 每成功批一行（AD-7）。
 */

export const REEMBED_BATCH_SIZE = 10;

export interface ReembedResult {
  reembedded: number;
  degraded: number;
  usageRows: number;
}

export async function runReembed(
  db: Db,
  deps: { embed: EmbeddingPort | null; now: string },
): Promise<ReembedResult> {
  const out: ReembedResult = { reembedded: 0, degraded: 0, usageRows: 0 };
  if (!deps.embed) return out;
  const items = db
    .prepare(
      "SELECT id, title, body_clean FROM items WHERE embedding IS NULL AND archived_on_arrival = 0 ORDER BY created_at, id",
    )
    .all() as Array<{ id: string; title: string; body_clean: string | null }>;
  if (items.length === 0 || !ensureVec(db)) return out;

  const update = db.prepare("UPDATE items SET embedding = ? WHERE id = ?");
  for (let i = 0; i < items.length; i += REEMBED_BATCH_SIZE) {
    const batch = items.slice(i, i + REEMBED_BATCH_SIZE);
    try {
      const r = await deps.embed.embedMany(batch.map((it) => `${it.title}\n${it.body_clean ?? ""}`.slice(0, 4000)));
      batch.forEach((it, idx) => {
        update.run(JSON.stringify(r.vectors[idx]), it.id);
        vecInsert(db, it.id, r.vectors[idx]);
      });
      out.reembedded += batch.length;
      db.prepare(
        "INSERT INTO usage_log (id, caller, role_id, model, input_tokens, output_tokens, created_at) VALUES (?, 'aggregate', NULL, ?, ?, ?, ?)",
      ).run(ulid(), (deps.embed as { model?: string }).model ?? "embedding-3", r.usage.inputTokens, r.usage.outputTokens, deps.now);
      out.usageRows += 1;
    } catch (e) {
      out.degraded += batch.length;
      logEvent({
        module: "pipeline", stage: "reembed", level: "warn",
        event: "batch-degraded", size: batch.length, reason: String(e).slice(0, 200),
      });
    }
  }
  return out;
}
