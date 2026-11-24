import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// 缝 A（运行时）：tick 用注入时钟驱动，测试不靠真实等待；cron 装配本身由票 06 的人工冒烟承载。
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "octopus-sched-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

async function setup() {
  const { openDb } = await import("../src/shared/db/connection");
  const { runMigrations } = await import("../src/shared/db/migrate");
  const { tick } = await import("../src/modules/pipeline/scheduler");
  const db = openDb(join(dir, "sched.db"));
  runMigrations(db);
  return { db, tick };
}

const T0 = "2026-01-01T00:00:00.000Z";
const plusMin = (iso: string, m: number) => new Date(new Date(iso).getTime() + m * 60_000).toISOString();

describe("worker tick（AD-1/AD-11，心跳自检）", () => {
  it("首 tick：自产心跳 job 并领取完成，完成戳=now", async () => {
    const { db, tick } = await setup();
    const r = await tick(db, { now: T0 });
    expect(r.action).toBe("completed");
    const row = db
      .prepare("SELECT type, status, completed_at FROM jobs WHERE type='platform.heartbeat'")
      .get() as { type: string; status: string; completed_at: string };
    expect(row.status).toBe("done");
    expect(row.completed_at).toBe(T0);
  });

  it("同分钟重复 tick：dedupe 拦住重复入队，无活可领 → idle", async () => {
    const { db, tick } = await setup();
    await tick(db, { now: T0 });
    const r = await tick(db, { now: plusMin(T0, 0.5) });
    expect(r.action).toBe("idle");
    const n = db.prepare("SELECT COUNT(*) AS n FROM jobs").get() as { n: number };
    expect(n.n).toBe(1); // 没有第二条心跳
  });

  it("下一分钟 tick：新心跳照常入队并完成（周期性）", async () => {
    const { db, tick } = await setup();
    await tick(db, { now: T0 });
    const r = await tick(db, { now: plusMin(T0, 1) });
    expect(r.action).toBe("completed");
    const n = db.prepare("SELECT COUNT(*) AS n FROM jobs WHERE status='done'").get() as { n: number };
    expect(n.n).toBe(2);
  });
});

describe("每日自产 platform.backup（epic-6 票 03，与 retention 同款形状）", () => {
  it("LOCAL_TZ 日 dedupe：同日第二 tick 不重复；备份落 DATABASE_PATH 同目录 backups/", async () => {
    const prevDbPath = process.env.DATABASE_PATH;
    process.env.DATABASE_PATH = join(dir, "sched.db"); // 备份落 temp，不污染仓库 ./data
    try {
      const { db, tick } = await setup();
      const fetcher = { async fetch() { return { status: 200, body: "<rss></rss>" }; } };
      await tick(db, { now: T0, fetcher });
      const first = db
        .prepare("SELECT status, dedupe_key FROM jobs WHERE type='platform.backup'")
        .get() as { status: string; dedupe_key: string };
      expect(first?.dedupe_key).toBe("backup:2026-01-01"); // UTC 00:00 → 上海 08:00 同日
      expect(first?.status).toBe("done"); // 本 tick 领空消化

      await tick(db, { now: plusMin(T0, 1), fetcher });
      const n = db.prepare("SELECT COUNT(*) AS n FROM jobs WHERE type='platform.backup'").get() as { n: number };
      expect(n.n).toBe(1); // 同日 dedupe：不重复自产
    } finally {
      if (prevDbPath === undefined) delete process.env.DATABASE_PATH;
      else process.env.DATABASE_PATH = prevDbPath;
    }
  });
});

describe("每日自产 aggregate.reembed（epic-7 票 02：自愈闭环）", () => {
  it("LOCAL_TZ 日 dedupe：随 backup/retention 同款形状入队并本 tick 消化", async () => {
    const { db, tick } = await setup();
    const fetcher = { async fetch() { return { status: 200, body: "<rss></rss>" }; } };
    await tick(db, { now: T0, fetcher });
    const row = db
      .prepare("SELECT status, dedupe_key FROM jobs WHERE type='aggregate.reembed'")
      .get() as { status: string; dedupe_key: string };
    expect(row?.dedupe_key).toBe("reembed:2026-01-01");
    expect(row?.status).toBe("done"); // 空 items 早退，本 tick 消化完
    await tick(db, { now: plusMin(T0, 1), fetcher });
    const n = db.prepare("SELECT COUNT(*) AS n FROM jobs WHERE type='aggregate.reembed'").get() as { n: number };
    expect(n.n).toBe(1); // 同日 dedupe
  });
});
