import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// 缝 A（运行时）：一次性 SQLite 文件 + 真代码。不 mock 数据库。
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "octopus-test-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("连接纪律（AD-12）", () => {
  it("PRAGMA 只在一处配置：WAL / busy_timeout=5000 / synchronous=NORMAL", async () => {
    const { openDb } = await import("../src/shared/db/connection");
    const db = openDb(join(dir, "test.db"));
    // 防的事故：app/worker 双写者下锁饿死与 SQLITE_BUSY 崩溃；纪律散落各宿主后漂移。
    expect(db.pragma("journal_mode", { simple: true })).toBe("wal");
    expect(db.pragma("busy_timeout", { simple: true })).toBe(5000);
    expect(db.pragma("synchronous", { simple: true })).toBe(1); // NORMAL
    db.close();
  });
});

describe("迁移基座（C5，state-in-DB）", () => {
  it("可重放：应用两次 schema 不变；jobs 表与 dedupe_key 唯一索引就位", async () => {
    const { openDb } = await import("../src/shared/db/connection");
    const { runMigrations } = await import("../src/shared/db/migrate");
    const db = openDb(join(dir, "migrate.db"));
    // 防的事故：schema 演进不可追溯、新环境无法一键重建（C5 重启可恢复的前提）。
    runMigrations(db);
    const first = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '__drizzle%' ORDER BY name").all();
    runMigrations(db); // 幂等：二次应用是 no-op
    const second = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '__drizzle%' ORDER BY name").all();
    expect(second).toEqual(first);

    const tables = (second as { sql: string }[]).map((r) => r.sql).join("\n");
    expect(tables).toContain("jobs");
    expect(tables).toContain("dedupe_key");
    for (const t of ["sources", "source_health", "raw_entries", "items", "item_sources", "usage_log"]) {
      expect(tables).toContain(t);
    }
    // 种子源（grill 决议：仅 HN 官方 RSS）
    const seed = db.prepare("SELECT kind, url FROM sources LIMIT 1").get() as { kind: string; url: string };
    expect(seed).toEqual({ kind: "hackernews", url: "https://news.ycombinator.com/rss" });
    // dedupe_key 唯一索引在位（AD-11 入队幂等的物理基础）
    const dup = expect(() =>
      db.exec("INSERT INTO jobs (id, type, status, dedupe_key, created_at) VALUES ('a','platform.heartbeat','pending','k1','2026-01-01T00:00:00Z'),('b','platform.heartbeat','pending','k1','2026-01-01T00:00:00Z')"),
    );
    // sqlite 中 UNIQUE 索引对 NULL 不去重，但同键两行必须炸
    dup.toThrowError();
    // raw_entries.url_hash UK = 抓取去重的物理基础（AD-6）
    expect(() =>
      db.exec("INSERT INTO raw_entries (id, url_hash, url, discovered_at) VALUES ('r1','h','https://a','2026-01-01T00:00:00Z'),('r2','h','https://a','2026-01-01T00:00:00Z')"),
    ).toThrowError();
    db.close();
  });
});
