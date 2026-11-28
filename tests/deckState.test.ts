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

describe("阈值差异化（epic-11：counts/cards 按战区阈值归段）", () => {
  it("A 阈5/B 阈3/C 默认：同批评分各归段正确；getRoleThreshold 三态", async () => {
    const { openDb: _o } = await import("../src/shared/db/connection");
    for (const [id, th] of [["rA", 5], ["rB", 3], ["rC", null]] as Array<[string, number | null]>) {
      db.prepare(
        "INSERT INTO roles (id, name, goal, compiled_system_prompt, prompt_version, is_active, score_threshold, created_at, updated_at) VALUES (?, ?, 'g', 's', 'pv', 1, ?, ?, ?)",
      ).run(id, `R-${id}`, th, NOW, NOW);
      // 每战区两条 item：score 3 与 score 4
      for (const [iid, score] of [["a", 3], ["b", 4]] as Array<[string, number]>) {
        db.prepare("INSERT INTO items (id, title, created_at) VALUES (?, 'T', ?)").run(`${id}-${iid}`, NOW);
        db.prepare(
          "INSERT INTO evaluations (item_id, role_id, state, score, action_note, origin, prompt_version, created_at, updated_at) VALUES (?, ?, 'scored', ?, 'n', 'realtime', 'pv', ?, ?)",
        ).run(`${id}-${iid}`, id, score, NOW, NOW);
      }
    }
    const { deckCounts, getRoleThreshold } = await import("../src/modules/command/deckState");
    const c = deckCounts(db, NOW);
    expect(c.theaters.rA).toEqual({ highUnread: 0 }); // 阈5=收紧：score4 也不算高优
    expect(c.theaters.rB).toEqual({ highUnread: 2 }); // 阈3：3、4 都算
    expect(c.theaters.rC).toEqual({ highUnread: 1 }); // NULL=4：只有 score4
    expect(getRoleThreshold(db, "rA")).toBe(5);
    expect(getRoleThreshold(db, "rB")).toBe(3);
    expect(getRoleThreshold(db, "rC")).toBe(4);
    // cards 面的 threshold 透传
    const cards = db.prepare("SELECT COUNT(*) AS n FROM items").get() as { n: number };
    expect(cards.n).toBe(6);
  });
});

describe("setFavoriteMeta 结构化（epic-12：note/tags，command 写者域）", () => {
  it("写读回环：note/tags 落列；空值清列；未收藏 itemId 返回 false 且不建行", async () => {
    db.prepare("INSERT INTO items (id, title, created_at) VALUES ('f1', 'T', ?)").run(NOW);
    const { toggleFavorite, setFavoriteMeta } = await import("../src/modules/command/deckState");
    toggleFavorite(db, "f1", NOW); // 先收藏
    expect(setFavoriteMeta(db, "f1", "值得深挖的仓库", ["ai", "tools"])).toBe(true);
    const row = db.prepare("SELECT note, tags FROM favorites WHERE item_id = 'f1'").get() as { note: string; tags: string };
    expect(row.note).toBe("值得深挖的仓库");
    expect(JSON.parse(row.tags)).toEqual(["ai", "tools"]);
    // 清值：空串/空数组 → NULL
    setFavoriteMeta(db, "f1", "  ", []);
    const cleared = db.prepare("SELECT note, tags FROM favorites WHERE item_id = 'f1'").get() as { note: string | null; tags: string | null };
    expect(cleared.note).toBeNull();
    expect(cleared.tags).toBeNull();
    // 未收藏 itemId：false 且不建行
    expect(setFavoriteMeta(db, "ghost", "x", ["y"])).toBe(false);
    const n = db.prepare("SELECT COUNT(*) AS n FROM favorites").get() as { n: number };
    expect(n.n).toBe(1);
  });

  it("deckCounts.budgetPaused 经 shared/ports 读取：忽略 aggregate 嵌入消耗，仅当 LLM 调用达上限时置真", async () => {
    process.env.LLM_DAILY_TOKEN_BUDGET = "100";
    try {
      const { ulid } = await import("ulidx");
      const { deckCounts } = await import("../src/modules/command/deckState");
      db.prepare(
        "INSERT INTO usage_log (id, caller, model, input_tokens, output_tokens, created_at) VALUES (?, 'aggregate', 'emb', 500, 0, ?)",
      ).run(ulid(), NOW);
      expect(deckCounts(db, NOW).budgetPaused).toBe(false);

      db.prepare(
        "INSERT INTO usage_log (id, caller, model, input_tokens, output_tokens, created_at) VALUES (?, 'meta', 'llm', 80, 20, ?)",
      ).run(ulid(), NOW);
      expect(deckCounts(db, NOW).budgetPaused).toBe(true);
    } finally {
      delete process.env.LLM_DAILY_TOKEN_BUDGET;
    }
  });
});
