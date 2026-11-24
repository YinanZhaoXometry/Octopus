import type { Db } from "../../shared/db/connection";
import { logEvent } from "../../shared/platform/log";

/**
 * retention.sweep（C4）：未收藏情报正文 90 天清理——items.body_clean 与其 raw_entries.body_text
 * 置 NULL；标题/评估/配置/收藏永久保留（评估与收藏是护城河）。幂等：已 NULL 的不再计数。
 */
const RETENTION_DAYS = 90;

export interface RetentionResult {
  swept: number;
}

export function runRetentionSweep(db: Db, now: string): RetentionResult {
  const cutoff = new Date(new Date(now).getTime() - RETENTION_DAYS * 24 * 3600_000).toISOString();
  const stale = db
    .prepare(
      `SELECT i.id FROM items i
       WHERE i.created_at < ? AND i.body_clean IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM favorites f WHERE f.item_id = i.id)`,
    )
    .all(cutoff) as Array<{ id: string }>;
  for (const { id } of stale) {
    db.prepare("UPDATE items SET body_clean = NULL WHERE id = ?").run(id);
    db.prepare(
      "UPDATE raw_entries SET body_text = NULL WHERE item_id = ? AND body_text IS NOT NULL",
    ).run(id);
  }
  if (stale.length > 0) {
    logEvent({ module: "pipeline", stage: "retention.sweep", swept: stale.length });
  }
  return { swept: stale.length };
}
