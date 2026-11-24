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
