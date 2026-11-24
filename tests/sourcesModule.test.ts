import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Db } from "../src/shared/db/connection";

// 缝 A：sources 模块是 sources 表唯一写者（AD-5）；删源不删情报（R5）走 SET NULL。
const NOW = "2026-01-03T00:00:00.000Z";
let dir: string;
let db: Db;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "octopus-srcmod-"));
  const { openDb } = await import("../src/shared/db/connection");
  const { runMigrations } = await import("../src/shared/db/migrate");
  db = openDb(join(dir, "srcmod.db"));
  runMigrations(db);
});

afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("sources 模块（AD-5 唯一写者 + R5 删源不删情报）", () => {
  it("create/list 往返；list 带健康默认值（无 health 行=健康）", async () => {
    const m = await import("../src/modules/sources/config");
    const s = m.createSource(db, { kind: "rss", title: "博客", url: "https://b.example.com/rss", now: NOW });
    const list = m.listSources(db);
    expect(list).toHaveLength(2); // 种子 HN + 本源
    const mine = list.find((x) => x.id === s.id)!;
    expect(mine.isHealthy).toBe(true);
    expect(mine.consecutiveFailures).toBe(0);
    expect(m.unhealthyCount(db)).toBe(0);
  });

  it("删除含情报的源：sources 行消失、raw_entries 保住（source_id 置空）、items/item_sources 完好", async () => {
    const m = await import("../src/modules/sources/config");
    const s = m.createSource(db, { kind: "rss", title: "博客", url: "https://b.example.com/rss", now: NOW });
    // 造一条已入库情报
    db.exec(
      `INSERT INTO raw_entries (id, url_hash, url, source_id, discovered_at) VALUES ('r1','h1','https://b.example.com/p1','${s.id}','${NOW}')`,
    );
    db.exec(
      `INSERT INTO items (id, title, created_at) VALUES ('i1','P1','${NOW}')`,
    );
    db.exec(`INSERT INTO item_sources (item_id, raw_entry_id, created_at) VALUES ('i1','r1','${NOW}')`);

    m.deleteSource(db, s.id);
    expect((db.prepare("SELECT COUNT(*) AS n FROM sources WHERE id=?").get(s.id) as { n: number }).n).toBe(0);
    const raw = db.prepare("SELECT source_id FROM raw_entries WHERE id='r1'").get() as { source_id: string | null };
    expect(raw.source_id).toBeNull(); // 删源不删情报：成员关系与情报都在
    expect(db.prepare("SELECT COUNT(*) AS n FROM items").get()).toEqual({ n: 1 });
    expect(db.prepare("SELECT COUNT(*) AS n FROM item_sources").get()).toEqual({ n: 1 });
    // source_health 随源级联消失（运行态无主即无意义）
    expect(db.prepare("SELECT COUNT(*) AS n FROM source_health").get()).toEqual({ n: 1 }); // 只剩种子 HN
  });

  it("update 暂停/恢复；非法 kind 拒绝", async () => {
    const m = await import("../src/modules/sources/config");
    const s = m.createSource(db, { kind: "rss", title: "博客", url: "https://b.example.com/rss", now: NOW });
    m.updateSource(db, s.id, { isPaused: true });
    expect(m.listSources(db).find((x) => x.id === s.id)?.isPaused).toBe(true);
    m.updateSource(db, s.id, { isPaused: false });
    expect(m.listSources(db).find((x) => x.id === s.id)?.isPaused).toBe(false);
    expect(() =>
      m.createSource(db, { kind: "weibo" as never, title: "x", url: "https://x", now: NOW }),
    ).toThrow(/未知源类型/);
  });
});
