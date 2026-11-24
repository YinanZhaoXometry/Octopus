import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Db } from "../src/shared/db/connection";

// 缝 A：C4——未收藏正文 90 天清理；标题/评估/收藏永久保留。
const NOW = "2026-01-03T00:00:00.000Z";
const OLD = "2025-09-01T00:00:00.000Z"; // ~124 天前
const RECENT = "2025-12-20T00:00:00.000Z"; // 14 天前
let dir: string;
let db: Db;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "octopus-ret-"));
  const { openDb } = await import("../src/shared/db/connection");
  const { runMigrations } = await import("../src/shared/db/migrate");
  db = openDb(join(dir, "ret.db"));
  runMigrations(db);
});

afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

function insertItem(id: string, discovered: string, withRaw = true) {
  db.prepare(
    "INSERT INTO items (id, title, body_clean, created_at) VALUES (?, ?, ?, ?)",
  ).run(id, `T-${id}`, `正文-${id}`, discovered);
  if (withRaw) {
    db.prepare(
      "INSERT INTO raw_entries (id, url_hash, url, body_text, discovered_at) VALUES (?, ?, ?, ?, ?)",
    ).run(`re-${id}`, `h-${id}`, `https://x/${id}`, `原文-${id}`, discovered);
    db.prepare("UPDATE raw_entries SET item_id = ? WHERE id = ?").run(id, `re-${id}`);
  }
}

describe("retention.sweep（C4：90 天未收藏正文清理）", async () => {
  it("过期未收藏清 body；收藏的永久保留；新鲜的不动；标题/评估保留", async () => {
    const { runRetentionSweep } = await import("../src/modules/pipeline/retentionStage");
    insertItem("old", OLD);
    insertItem("old-fav", OLD);
    insertItem("new", RECENT);
    db.prepare("INSERT INTO favorites (item_id, created_at) VALUES (?, ?)").run('old-fav', NOW);
    db.prepare(
      "INSERT INTO evaluations (item_id, role_id, state, score, action_note, origin, prompt_version, created_at, updated_at) VALUES ('old','r1','scored',5,'n','realtime','pv',?,?)",
    ).run(NOW, NOW);

    const r = runRetentionSweep(db, NOW);
    expect(r.swept).toBe(1); // 只有 old
    const old = db.prepare("SELECT title, body_clean FROM items WHERE id='old'").get() as any;
    expect(old.title).toBe("T-old"); // 标题保留
    expect(old.body_clean).toBeNull(); // 正文清
    const raw = db.prepare("SELECT body_text FROM raw_entries WHERE id='re-old'").get() as any;
    expect(raw.body_text).toBeNull();
    const fav = db.prepare("SELECT body_clean FROM items WHERE id='old-fav'").get() as any;
    expect(fav.body_clean).toBe("正文-old-fav"); // 收藏永久保留
    const neu = db.prepare("SELECT body_clean FROM items WHERE id='new'").get() as any;
    expect(neu.body_clean).toBe("正文-new");
    const ev = db.prepare("SELECT score FROM evaluations WHERE item_id='old'").get() as any;
    expect(ev.score).toBe(5); // 评估永久保留
  });

  it("重放幂等（已清的不再计数）", async () => {
    const { runRetentionSweep } = await import("../src/modules/pipeline/retentionStage");
    insertItem("old", OLD);
    expect(runRetentionSweep(db, NOW).swept).toBe(1);
    expect(runRetentionSweep(db, NOW).swept).toBe(0);
  });
});
