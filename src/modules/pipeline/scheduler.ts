import type { Db } from "../../shared/db/connection";
import { logEvent } from "../../shared/platform/log";
import { claimNext, enqueue, runJob, type JobRow, type StageDeps } from "./jobs";

/**
 * worker tick（AD-1：阶段从 DB 读"待处理"行、写回状态，无内存队列）。
 * 每分钟一次：自产本分钟心跳 +（有 fetcher 依赖时）fetch.tick，然后领空队列。
 * 注：自产 tick 是消费机器自检（AD-5 释疑见 initiative memlog 2026-11-24）。
 */
export async function tick(
  db: Db,
  opts: { now: string; fetcher?: StageDeps["fetcher"]; embed?: StageDeps["embed"]; llm?: StageDeps["llm"]; channels?: StageDeps["channels"] },
): Promise<{ action: "completed" | "idle"; jobId?: string }> {
  const minute = opts.now.slice(0, 16); // ISO 前缀 = UTC 分钟
  const { id, queued } = enqueue(db, {
    type: "platform.heartbeat",
    dedupeKey: `heartbeat:${minute}`,
    now: opts.now,
  });
  logEvent({ module: "pipeline", stage: "scheduler.enqueue", jobId: id, type: "platform.heartbeat", queued });
  if (opts.fetcher) {
    const f = enqueue(db, { type: "fetch.tick", dedupeKey: `fetch:${minute}`, now: opts.now });
    logEvent({ module: "pipeline", stage: "scheduler.enqueue", jobId: f.id, type: "fetch.tick", queued: f.queued });
    // C4：每日一次正文保留清理（LOCAL_TZ 日期 dedupe）
    const { envStr, localDate } = await import("../../shared/platform/env");
    const day = localDate(opts.now, envStr("LOCAL_TZ", "Asia/Shanghai"));
    const rt = enqueue(db, { type: "retention.sweep", dedupeKey: `retention:${day}`, now: opts.now });
    if (rt.queued) logEvent({ module: "pipeline", stage: "scheduler.enqueue", jobId: rt.id, type: "retention.sweep", queued: true });
    // 数据主权（epic-6 票 03）：每日备份，同款 LOCAL_TZ 日 dedupe
    const bk = enqueue(db, { type: "platform.backup", dedupeKey: `backup:${day}`, now: opts.now });
    if (bk.queued) logEvent({ module: "pipeline", stage: "scheduler.enqueue", jobId: bk.id, type: "platform.backup", queued: true });
    // 自愈闭环（epic-7 票 02）：每日补算 429 期降级的 null 向量条目
    const re = enqueue(db, { type: "aggregate.reembed", dedupeKey: `reembed:${day}`, now: opts.now });
    if (re.queued) logEvent({ module: "pipeline", stage: "scheduler.enqueue", jobId: re.id, type: "aggregate.reembed", queued: true });
  }

  // 领空队列：本 tick 产出的 job 当 tick 消化完
  let last: { action: "completed" | "idle"; jobId?: string } = { action: "idle" };
  for (;;) {
    const job: JobRow | undefined = claimNext(db, { now: opts.now });
    if (!job) break;
    await runJob(db, job, opts.now, { fetcher: opts.fetcher, embed: opts.embed, llm: opts.llm, channels: opts.channels });
    logEvent({ module: "pipeline", stage: "scheduler.tick", jobId: job.id, type: job.type, action: "completed" });
    last = { action: "completed", jobId: job.id };
  }
  return last;
}
