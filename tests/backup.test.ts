import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync, existsSync, writeFileSync, readdirSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Db } from "../src/shared/db/connection";

// 缝 A：备份落盘（better-sqlite3 备份 API，WAL 一致快照）+ 按日期轮换保留 7 份。
// 目录注入（生产=DATABASE_PATH 同目录 backups/），真文件断言，不 mock。
let dir: string;
let backupDir: string;
let db: Db;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "octopus-backup-"));
  backupDir = join(dir, "backups");
  const { openDb } = await import("../src/shared/db/connection");
  const { runMigrations } = await import("../src/shared/db/migrate");
  db = openDb(join(dir, "main.db"));
  runMigrations(db);
});

afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("platform.backup（epic-6 票 03，数据主权落底）", () => {
  it("备份落盘：快照可重新打开并读出原行；文件名=LOCAL_TZ 日期", async () => {
    db.prepare("INSERT INTO items (id, title, created_at) VALUES ('i1', '标题一', '2026-01-01T00:00:00.000Z')").run();
    const { runBackup } = await import("../src/modules/pipeline/backupStage");
    const out = await runBackup(db, { backupDir, now: "2026-01-05T12:00:00.000Z", tz: "Asia/Shanghai" });

    expect(existsSync(out.path)).toBe(true);
    expect(out.path).toContain(`octopus-2026-01-05.db`); // LOCAL_TZ 日期（en-CA 横线格式）；UTC 12:00 → 上海同日
    const { openDb } = await import("../src/shared/db/connection");
    const snap = openDb(out.path);
    const row = snap.prepare("SELECT id, title FROM items WHERE id = 'i1'").get() as { title?: string };
    expect(row?.title).toBe("标题一"); // 快照独立可读出原行
    snap.close();
  });

  it("轮换：9 份历史 + 本次 = 只留最新 7 份；非备份文件不动", async () => {
    const { runBackup } = await import("../src/modules/pipeline/backupStage");
    mkdirSync(backupDir, { recursive: true }); // 假历史先落目录（runBackup 也会建，这里手工铺历史）
    for (let d = 1; d <= 9; d++) {
      writeFileSync(join(backupDir, `octopus-2026-01-0${d}.db`), "junk");
    }
    writeFileSync(join(backupDir, "notes.txt"), "not a backup");
    const out = await runBackup(db, { backupDir, now: "2026-01-10T12:00:00.000Z", tz: "Asia/Shanghai" });

    const left = readdirSync(backupDir).sort();
    expect(left).toHaveLength(8); // 7 份备份 + notes.txt
    expect(left).toContain("notes.txt"); // 噪音不动
    expect(left.filter((f) => f.startsWith("octopus-"))).toHaveLength(7);
    expect(left).not.toContain("octopus-2026-01-01.db"); // 最老被清
    expect(left).toContain("octopus-2026-01-09.db");     // 次新保留
    expect(out.path).toContain("octopus-2026-01-10.db"); // 本次
  });
});
