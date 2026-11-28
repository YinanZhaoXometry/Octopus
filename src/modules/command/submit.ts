import { ulid } from "ulidx";
import type { Db } from "../../shared/db/connection";
import { envStr, localDate } from "../../shared/platform/env";

/**
 * command 对 jobs 只做 INSERT（AD-2/AD-5：投递面）。
 * Backfill 幂等键按 LOCAL_TZ 日期（FR-13：重复触发不排队第二个任务）。
 */
export function submitBackfill(db: Db, roleId: string, now: string): { queued: boolean } {
  const day = localDate(now, envStr("LOCAL_TZ", "Asia/Shanghai"));
  const res = db
    .prepare(
      `INSERT INTO jobs (id, type, status, dedupe_key, payload, created_at)
       VALUES (?, 'evaluate.backfill', 'pending', ?, ?, ?)
       ON CONFLICT(dedupe_key) DO NOTHING`,
    )
    .run(ulid(), `backfill:${roleId}:${day}`, JSON.stringify({ roleId, since: new Date(new Date(now).getTime() - 24 * 3600_000).toISOString() }), now);
  if (res.changes === 0) return { queued: false };
  return { queued: true };
}

/** Backfill 进度（FR-13）：今日 job 的状态 + 该幕僚今日评估计数。 */
export function backfillStatus(db: Db, roleId: string, now: string): {
  queued: boolean;
  jobStatus: string | null;
} {
  const day = localDate(now, envStr("LOCAL_TZ", "Asia/Shanghai"));
  const job = db
    .prepare("SELECT status FROM jobs WHERE dedupe_key = ? ORDER BY created_at DESC LIMIT 1")
    .get(`backfill:${roleId}:${day}`) as { status: string } | undefined;
  return { queued: !!job, jobStatus: job?.status ?? null };
}

/** FR-22 手动重评：独立 dedupe（分钟级）——不撞首采幂等锁；回执命中则免费，failed/unknown 则重发（AD-7）。 */
export function submitReEvaluate(db: Db, itemId: string, roleId: string, now: string): { queued: boolean } {
  const minute = now.slice(0, 16);
  const res = db
    .prepare(
      `INSERT INTO jobs (id, type, status, dedupe_key, payload, created_at)
       VALUES (?, 'evaluate.item', 'pending', ?, ?, ?)
       ON CONFLICT(dedupe_key) DO NOTHING`,
    )
    .run(ulid(), `eval:${itemId}:${roleId}:reval:${minute}`, JSON.stringify({ itemId, roleId, manual: true }), now);
  return { queued: res.changes > 0 };
}

/** epic-7 票 02：手动补算端点投递（jobs 只 INSERT）；分钟级独立 dedupe，不撞每日自产键（模式同手动重评）。 */
export function submitReembed(db: Db, now: string): { queued: boolean } {
  const day = localDate(now, envStr("LOCAL_TZ", "Asia/Shanghai"));
  const minute = now.slice(0, 16);
  const res = db
    .prepare(
      `INSERT INTO jobs (id, type, status, dedupe_key, payload, created_at)
       VALUES (?, 'aggregate.reembed', 'pending', ?, '{}', ?)
       ON CONFLICT(dedupe_key) DO NOTHING`,
    )
    .run(ulid(), `reembed:${day}:manual:${minute}`, now);
  return { queued: res.changes > 0 };
}
