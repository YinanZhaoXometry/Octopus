import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// 缝 A（运行时）：一次性 SQLite 文件 + 真代码，两个真实连接模拟双宿主。不 mock 数据库。
let dir: string;
let dbPath: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "octopus-jobs-"));
  dbPath = join(dir, "jobs.db");
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

async function setup() {
  const { openDb } = await import("../src/shared/db/connection");
  const { runMigrations } = await import("../src/shared/db/migrate");
  const { enqueue, claimNext, completeJob, runJob } = await import("../src/modules/pipeline/jobs");
  const db = openDb(dbPath);
  runMigrations(db);
  return { db, enqueue, claimNext, completeJob, runJob };
}

const T0 = "2026-01-01T00:00:00.000Z";
const plusMin = (iso: string, m: number) => new Date(new Date(iso).getTime() + m * 60_000).toISOString();

describe("job 机制（AD-11）", () => {
  it("原子领取：双连接下同一 pending job 恰好一个赢", async () => {
    const { openDb } = await import("../src/shared/db/connection");
    const { runMigrations } = await import("../src/shared/db/migrate");
    const m1 = await import("../src/modules/pipeline/jobs");
    const dbA = openDb(dbPath);
    const dbB = openDb(dbPath);
    runMigrations(dbA);
    m1.enqueue(dbA, { type: "platform.heartbeat", now: T0 });
    // 防的事故：两个宿主各领同一 job → 双跑副作用（Backfill 重复花钱等）。
    const a = m1.claimNext(dbA, { now: plusMin(T0, 1) });
    const b = m1.claimNext(dbB, { now: plusMin(T0, 1) });
    expect(a).toBeDefined();
    expect(b).toBeUndefined();
    expect(a!.status).toBe("processing");
    dbA.close();
    dbB.close();
  });

  it("租约回收：租期内不可重领，超时后被重新领取", async () => {
    const { db, enqueue, claimNext } = await setup();
    enqueue(db, { type: "platform.heartbeat", now: T0 });
    expect(claimNext(db, { now: plusMin(T0, 1) })).toBeDefined();
    // 租约默认 10 分钟：第 9 分钟不可领取
    expect(claimNext(db, { now: plusMin(T0, 10) })).toBeUndefined();
    // 超时回收：第 11 分钟可重新领取同一 job（幂等性保证重跑无害）
    const reclaimed = claimNext(db, { now: plusMin(T0, 11) });
    expect(reclaimed).toBeDefined();
    expect(reclaimed!.status).toBe("processing");
  });

  it("dedupe_key 幂等入队：同键二次入队静默跳过", async () => {
    const { db, enqueue } = await setup();
    const first = enqueue(db, { type: "evaluate.backfill", dedupeKey: "backfill:role-1:2026-01-01", now: T0 });
    const again = enqueue(db, { type: "evaluate.backfill", dedupeKey: "backfill:role-1:2026-01-01", now: plusMin(T0, 5) });
    expect(first.queued).toBe(true);
    expect(again.queued).toBe(false);
    expect(again.id).toBe(first.id);
    const n = db.prepare("SELECT COUNT(*) AS n FROM jobs").get() as { n: number };
    expect(n.n).toBe(1);
  });

  it("心跳 job 端到端：入队 → 领取 → 执行 → 完成戳", async () => {
    const { db, enqueue, claimNext, runJob } = await setup();
    const t1 = plusMin(T0, 1);
    enqueue(db, { type: "platform.heartbeat", now: T0 });
    const job = claimNext(db, { now: t1 })!;
    runJob(db, job, t1);
    const row = db.prepare("SELECT status, completed_at FROM jobs WHERE id=?").get(job.id) as {
      status: string;
      completed_at: string;
    };
    expect(row.status).toBe("done");
    expect(row.completed_at).toBe(t1);
  });

  it("未知类型 job 执行即失败（闭合枚举的消费端守卫）", async () => {
    const { db, enqueue, claimNext, runJob } = await setup();
    // 绕过 enqueue 的类型检查直插一个枚举外类型，证明消费端拒绝
    db.exec("INSERT INTO jobs (id, type, status, created_at) VALUES ('x','bogus.tick','pending','2026-01-01T00:00:00Z')");
    const job = claimNext(db, { now: T0 })!;
    expect(() => runJob(db, job, T0)).not.toThrow();
    const row = db.prepare("SELECT status, last_error FROM jobs WHERE id='x'").get() as {
      status: string;
      last_error: string;
    };
    expect(row.status).toBe("failed");
    expect(row.last_error).toContain("枚举");
  });
});
