import type { Db } from "../../shared/db/connection";
import { logEvent } from "../../shared/platform/log";
import { claimNext, enqueue, runJob, type JobRow } from "./jobs";

/**
 * worker tick（AD-1：阶段从 DB 读"待处理"行、写回状态，无内存队列）。
 * 每分钟一次：自产本分钟的心跳 job（dedupe 保证重启不重复）→ 领取 → 执行。
 * 注：心跳入队是消费机器自检（AD-5 释疑见 initiative memlog 2026-11-24）。
 */
export function tick(db: Db, opts: { now: string }): { action: "completed" | "idle"; jobId?: string } {
  const minute = opts.now.slice(0, 16); // ISO 前缀 = UTC 分钟
  const { id, queued } = enqueue(db, {
    type: "platform.heartbeat",
    dedupeKey: `heartbeat:${minute}`,
    now: opts.now,
  });
  logEvent({ module: "pipeline", stage: "scheduler.enqueue", jobId: id, type: "platform.heartbeat", queued });

  const job: JobRow | undefined = claimNext(db, { now: opts.now });
  if (!job) {
    logEvent({ module: "pipeline", stage: "scheduler.tick", detail: "idle" });
    return { action: "idle" };
  }
  runJob(db, job, opts.now);
  logEvent({ module: "pipeline", stage: "scheduler.tick", jobId: job.id, type: job.type, action: "completed" });
  return { action: "completed", jobId: job.id };
}
