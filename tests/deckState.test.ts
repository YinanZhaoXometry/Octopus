import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Db } from "../src/shared/db/connection";

// 缝 A：deckState 是 read_state/favorites/preferences 唯一写者（AD-5）；cards/counts 真值语义。
const NOW = "2026-01-03T00:00:00.000Z";
let dir: string;
let db: Db;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "octopus-deck-"));
  const { openDb } = await import("../src/shared/db/connection");
  const { runMigrations } = await import("../src/shared/db/migrate");
  db = openDb(join(dir, "deck.db"));
  runMigrations(db);
  db.prepare(
    "INSERT INTO roles (id, name, goal, compiled_system_prompt, prompt_version, is_active, created_at, updated_at) VALUES ('r1','R','g','s','pv1',1,?,?)",
  ).run(NOW, NOW);
});

afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

function insertItem(id: string, archived = false) {
  db.prepare(
    "INSERT INTO items (id, title, body_clean, archived_on_arrival, created_at, published_at) VALUES (?, ?, ?, ?, ?, ?)",
  ).run(id, `T-${id}`, "b", archived ? 1 : 0, NOW, NOW);
}

function insertEval(itemId: string, state = "scored", score: number | null = 5) {
  db.prepare(
    "INSERT INTO evaluations (item_id, role_id, state, score, action_note, origin, prompt_version, created_at, updated_at) VALUES (?, 'r1', ?, ?, ?, 'realtime', 'pv1', ?, ?)",
  ).run(itemId, state, score, "n", NOW, NOW);
}

describe("deckState（AD-5 command 写者 + counts/cards 真值）", async () => {
  const { markRead, snooze, unSnooze, toggleFavorite, getCards, deckCounts } = await import(
    "../src/modules/command/deckState"
  );

  it("角标真值：scored≥4 且无 read_state 行才计；清零/搁置/归档语义", async () => {
    insertItem("i1");
    insertItem("i2");
    insertItem("i3");
    insertItem("i4", true); // 归档
    insertEval("i1", "scored", 5);
    insertEval("i2", "scored", 4);
    insertEval("i3", "scored", 2); // 低分不计
    insertEval("i4", "scored", 5); // 归档不计
    expect(deckCounts(db, NOW).theaters["r1"].highUnread).toBe(2);
    markRead(db, "i1", "r1", NOW); // 进入战区清零语义
    expect(deckCounts(db, NOW).theaters["r1"].highUnread).toBe(1);
    snooze(db, "i2", "r1", NOW);
    expect(deckCounts(db, NOW).theaters["r1"].highUnread).toBe(0);
    unSnooze(db, "i2", "r1");
    expect(deckCounts(db, NOW).theaters["r1"].highUnread).toBe(1);
  });

  it("getCards：filtered 不出；failed/无评估行进待处理；snoozed/favorite 反映", async () => {
    insertItem("c1");
    insertItem("c2");
    insertItem("c3");
    insertItem("c4");
    insertEval("c1", "scored", 5);
    insertEval("c2", "filtered", null);
    insertEval("c3", "failed", null);
    // c4 无评估行 → pending
    toggleFavorite(db, "c1", NOW);
    snooze(db, "c4", "r1", NOW);
    const cards = getCards(db, "r1");
    expect(cards.map((c) => c.id).sort()).toEqual(["c1", "c3", "c4"]); // c2 filtered 不出
    expect(cards.find((c) => c.id === "c1")?.favorite).toBe(true);
    expect(cards.find((c) => c.id === "c3")?.state).toBe("failed");
    expect(cards.find((c) => c.id === "c4")?.state).toBe("pending");
    expect(cards.find((c) => c.id === "c4")?.disposition).toBe("snoozed");
  });

  it("favorite 翻转幂等；unsnooze 删 snoozed 行", async () => {
    insertItem("f1");
    expect(toggleFavorite(db, "f1", NOW).favorite).toBe(true);
    expect(toggleFavorite(db, "f1", NOW).favorite).toBe(false);
    insertItem("f2");
    insertEval("f2", "scored", 4);
    markRead(db, "f2", "r1", NOW);
    snooze(db, "f2", "r1", NOW); // 最新语义覆盖 read
    unSnooze(db, "f2", "r1");
    const row = db.prepare("SELECT disposition FROM read_state WHERE item_id='f2'").get() as any;
    expect(row).toBeUndefined();
  });
});
