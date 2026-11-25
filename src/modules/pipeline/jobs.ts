import { join, dirname } from "node:path";
import { ulid } from "ulidx";
import { defaultDbPath, type Db } from "../../shared/db/connection";
import { JOB_TYPES, type JobType } from "../../shared/db/schema";
import { envStr } from "../../shared/platform/env";

/**
 * job 机制（AD-11）：原子领取、租约回收、dedupe_key 幂等入队、闭合类型枚举。
 * 本模块是 jobs 表 UPDATE/DELETE 的唯一写者（AD-5：消费只属 pipeline）；
 * command 对 jobs 只做 INSERT（AD-2，epic-3 落 Backfill 入口时走 command 自己的投递面）。
 * 注（AD-5 释疑，见 initiative memlog 2026-11-24）：worker 自产的运维心跳 tick
 * （platform.heartbeat 入队）是消费机器的自检，不是业务投递。
 */

/** 租约分钟数：processing 行 claimed_at 超时即可被重新领取（幂等保证重跑无害）。 */
export const LEASE_MINUTES = 10;

export interface JobRow {
  id: string;
  type: string;
  status: string;
  dedupe_key: string | null;
  payload: string | null;
  created_at: string;
  claimed_at: string | null;
  completed_at: string | null;
  last_error: string | null;
}

export function enqueue(
  db: Db,
  input: { type: JobType; dedupeKey?: string; payload?: unknown; now: string },
): { id: string; queued: boolean } {
  if (!JOB_TYPES.includes(input.type)) {
    throw new Error(
      `jobs.type 闭合枚举（AD-11）：${input.type} 不在枚举内 — 先加进 shared/db/schema 的 JOB_TYPES 与断言⑤测试，再使用`,
    );
  }
  const id = ulid();
  const payload = input.payload === undefined ? null : JSON.stringify(input.payload);
  const res = db
    .prepare(
      `INSERT INTO jobs (id, type, status, dedupe_key, payload, created_at)
       VALUES (?, ?, 'pending', ?, ?, ?)
       ON CONFLICT(dedupe_key) DO NOTHING`,
    )
    .run(id, input.type, input.dedupeKey ?? null, payload, input.now);
  if (res.changes === 0) {
    const existing = db
      .prepare("SELECT id FROM jobs WHERE dedupe_key = ?")
      .get(input.dedupeKey) as { id: string };
    return { id: existing.id, queued: false };
  }
  return { id, queued: true };
}

/**
 * 领取 = 先回收过期租约，再单条原子 UPDATE…RETURNING。
 * 两个真实连接并发时 SQLite 串行化写，同一 pending 行只可能被一条 UPDATE 命中。
 */
export function claimNext(
  db: Db,
  opts: { now: string; leaseMinutes?: number },
): JobRow | undefined {
  const lease = opts.leaseMinutes ?? LEASE_MINUTES;
  const leaseCutoff = new Date(new Date(opts.now).getTime() - lease * 60_000).toISOString();
  db.prepare(
    `UPDATE jobs SET status='pending', claimed_at=NULL
     WHERE status='processing' AND claimed_at <= ?`,
  ).run(leaseCutoff);
  return db
    .prepare(
      `UPDATE jobs SET status='processing', claimed_at=?
       WHERE id = (SELECT id FROM jobs WHERE status='pending' ORDER BY created_at, id LIMIT 1)
       RETURNING id, type, status, dedupe_key, payload, created_at, claimed_at, completed_at, last_error`,
    )
    .get(opts.now) as JobRow | undefined;
}

export function completeJob(db: Db, id: string, now: string): void {
  db.prepare(`UPDATE jobs SET status='done', completed_at=? WHERE id=?`).run(now, id);
}

export function failJob(db: Db, id: string, error: string, now: string): void {
  db.prepare(`UPDATE jobs SET status='failed', last_error=?, completed_at=? WHERE id=?`).run(
    error.slice(0, 500),
    now,
    id,
  );
}

/**
 * 执行分发：jobs.type 闭合枚举的消费端守卫 —— 枚举外类型一律 fail，绝不静默跳过。
 * deps 携带 stage 所需端口（AD-3：业务只认接口，测试注入 fixture）。
 */
export interface StageDeps {
  fetcher?: import("../../shared/ports/fetcher").FetcherPort;
  embed?: import("../../shared/ports/embedding").EmbeddingPort | null;
  llm?: import("../../shared/ports/llm").LlmPort | null;
  channels?: import("../../shared/ports/push").PushPort[];
}

export async function runJob(db: Db, job: JobRow, now: string, deps: StageDeps = {}): Promise<void> {
  switch (job.type as JobType) {
    case "platform.heartbeat":
      // 心跳的唯一产出：完成戳本身。05 以最近完成的心跳行推导 worker 活性。
      completeJob(db, job.id, now);
      break;
    case "evaluate.item":
    case "evaluate.backfill": {
      if (!deps.llm) {
        failJob(db, job.id, "评估缺 LLM 端口依赖（未配置 LLM_API_KEY）", now);
        return;
      }
      try {
        const { runEvaluateJob } = await import("./evaluateStage");
        await runEvaluateJob(db, job, deps.llm, now, { channels: deps.channels ?? [] });
        completeJob(db, job.id, now);
      } catch (e) {
        failJob(db, job.id, `评估 job 失败：${String(e).slice(0, 300)}`, now);
      }
      break;
    }
    case "retention.sweep": {
      try {
        const { runRetentionSweep } = await import("./retentionStage");
        runRetentionSweep(db, now);
        completeJob(db, job.id, now);
      } catch (e) {
        failJob(db, job.id, `retention 失败：${String(e).slice(0, 300)}`, now);
      }
      break;
    }
    case "aggregate.reembed": {
      try {
        const { runReembed } = await import("./reembedStage");
        await runReembed(db, { embed: deps.embed ?? null, now });
        completeJob(db, job.id, now);
      } catch (e) {
        failJob(db, job.id, `reembed 失败：${String(e).slice(0, 300)}`, now);
      }
      break;
    }
    case "platform.backup": {
      try {
        const { runBackup } = await import("./backupStage");
        const backupDir = join(dirname(defaultDbPath()), "backups");
        await runBackup(db, { backupDir, now, tz: envStr("LOCAL_TZ", "Asia/Shanghai") });
        completeJob(db, job.id, now);
      } catch (e) {
        failJob(db, job.id, `backup 失败：${String(e).slice(0, 300)}`, now);
      }
      break;
    }
    case "fetch.tick": {
      if (!deps.fetcher) {
        failJob(db, job.id, "fetch.tick 缺 fetcher 端口依赖（AD-3）", now);
        return;
      }
      try {
        const { runFetchTick } = await import("./fetchStage");
        const r = await runFetchTick(db, { fetcher: deps.fetcher, embed: deps.embed ?? null, now });
        completeJob(db, job.id, now);
        console.log(
          JSON.stringify({ ts: now, module: "pipeline", stage: "fetch.tick", scanned: r.scanned, inserted: r.inserted, failures: r.failures }),
        );
      } catch (e) {
        failJob(db, job.id, `fetch.tick 失败：${String(e).slice(0, 300)}`, now);
      }
      break;
    }
    default:
      failJob(db, job.id, `jobs.type 闭合枚举（AD-11）：未知类型 ${job.type}，拒绝执行`, now);
  }
}
