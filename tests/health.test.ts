import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// 缝 A（运行时）：health() 是心跳端点与空壳页共用的同一函数——只测它，路由是薄壳。
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "octopus-health-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

async function setup() {
  const { openDb } = await import("../src/shared/db/connection");
  const { runMigrations } = await import("../src/shared/db/migrate");
  const { health } = await import("../src/modules/command/health");
  const dbPath = join(dir, "health.db");
  const db = openDb(dbPath);
  runMigrations(db);
  return { db, dbPath, health };
}

const T0 = "2026-01-01T00:00:00.000Z";
const plusSec = (iso: string, s: number) => new Date(new Date(iso).getTime() + s * 1000).toISOString();

describe("三方健康（AD-15 只读感知；worker 活性=最近完成的心跳行）", () => {
  it("app/db 恒 ok；无心跳记录时 worker=null", async () => {
    const { dbPath, health } = await setup();
    const h = health(dbPath, T0);
    expect(h.app).toBe("ok");
    expect(h.db).toBe("ok");
    expect(h.worker).toBeNull();
  });

  it("心跳完成 30 秒内 worker=fresh；90 秒阈值外 fresh=false", async () => {
    const { db, dbPath, health } = await setup();
    db.exec(
      `INSERT INTO jobs (id, type, status, created_at, completed_at)
       VALUES ('h1','platform.heartbeat','done','${T0}','${T0}')`,
    );
    const fresh = health(dbPath, plusSec(T0, 30));
    expect(fresh.worker).toEqual({ lastTick: T0, fresh: true });
    const stale = health(dbPath, plusSec(T0, 95));
    expect(stale.worker).toEqual({ lastTick: T0, fresh: false });
  });

  it("只认已完成的最近一行；db 打不开时 db=error 不抛", async () => {
    const { db, dbPath, health } = await setup();
    db.exec(
      `INSERT INTO jobs (id, type, status, created_at, completed_at) VALUES ('h1','platform.heartbeat','done','${T0}','${T0}')`,
    );
    db.exec(
      `INSERT INTO jobs (id, type, status, created_at, claimed_at, completed_at) VALUES ('h2','platform.heartbeat','processing','${plusSec(T0, 60)}','${plusSec(T0, 60)}',NULL)`,
    );
    // processing 未完成不算 tick：worker 仍是 fresh 判据来自 h1
    const h = health(dbPath, plusSec(T0, 61));
    expect(h.worker).toEqual({ lastTick: T0, fresh: true });

    const broken = health(join(dir, "no-such-dir", "x.db"), T0);
    expect(broken.db).toBe("error");
    expect(broken.app).toBe("ok"); // 函数本身活着
  });
});
