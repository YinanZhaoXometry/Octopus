import type { Db } from "../../shared/db/connection";
import { isLlmBudgetPaused } from "../../shared/ports";

/**
 * 指挥台状态面（AD-2/AD-5）：command 是 read_state/favorites/preferences 唯一写者。
 * 情报内容只读（items/evaluations 属 pipeline 域，读不设限）。
 */

export function markRead(db: Db, itemId: string, roleId: string, now: string): void {
  db.prepare(
    `INSERT INTO read_state (item_id, role_id, disposition, created_at) VALUES (?, ?, 'read', ?)
     ON CONFLICT(item_id, role_id) DO UPDATE SET disposition='read'`,
  ).run(itemId, roleId, now);
}

/** 搁置（R2）：移出高优流、不计角标；撤销=删行。 */
export function snooze(db: Db, itemId: string, roleId: string, now: string): void {
  db.prepare(
    `INSERT INTO read_state (item_id, role_id, disposition, created_at) VALUES (?, ?, 'snoozed', ?)
     ON CONFLICT(item_id, role_id) DO UPDATE SET disposition='snoozed'`,
  ).run(itemId, roleId, now);
}

export function unSnooze(db: Db, itemId: string, roleId: string): void {
  db.prepare("DELETE FROM read_state WHERE item_id = ? AND role_id = ? AND disposition = 'snoozed'").run(
    itemId,
    roleId,
  );
}

export function toggleFavorite(db: Db, itemId: string, now: string): { favorite: boolean } {
  const res = db
    .prepare("INSERT OR IGNORE INTO favorites (item_id, created_at) VALUES (?, ?)")
    .run(itemId, now);
  if (res.changes === 0) {
    db.prepare("DELETE FROM favorites WHERE item_id = ?").run(itemId);
    return { favorite: false };
  }
  return { favorite: true };
}

/** 取消收藏（灵感库 DELETE 端点）：favorites 的写经 command 模块正门（AD-5/AD-18②）。 */
export function unFavorite(db: Db, itemId: string): void {
  db.prepare("DELETE FROM favorites WHERE item_id = ?").run(itemId);
}

/** 结构化整理（epic-12）：note 一句话判断 + tags 标签（JSON 数组字符串）。未收藏 itemId 不建行。 */
export function setFavoriteMeta(db: Db, itemId: string, note: string, tags: string[]): boolean {
  const exists = db.prepare("SELECT 1 FROM favorites WHERE item_id = ?").get(itemId);
  if (!exists) return false;
  db.prepare("UPDATE favorites SET note = ?, tags = ? WHERE item_id = ?").run(
    note.trim() || null,
    tags.length > 0 ? JSON.stringify(tags) : null,
    itemId,
  );
  return true;
}

export interface DeckCardRow {
  id: string;
  title: string;
  score: number | null;
  actionNote: string | null;
  sources: Array<{ label: string; url: string }>;
  publishedAt: string | null;
  state: "scored" | "failed" | "pending"; // filtered 不出（FR-23 显式过滤）
  disposition: "read" | "snoozed" | null;
  favorite: boolean;
}

/** 战区卡片（R1/R2 数据面）：filtered 不出；无评估行=待评估（前端进待处理段）。 */
export function getCards(db: Db, roleId: string): DeckCardRow[] {
  const rows = db
    .prepare(
      `SELECT i.id, i.title, e.score, e.action_note, e.state,
              COALESCE(rs.disposition, NULL) AS disposition,
              (f.item_id IS NOT NULL) AS favorite,
              i.published_at
       FROM items i
       LEFT JOIN evaluations e ON e.item_id = i.id AND e.role_id = ?
       LEFT JOIN read_state rs ON rs.item_id = i.id AND rs.role_id = ?
       LEFT JOIN favorites f ON f.item_id = i.id
       WHERE i.archived_on_arrival = 0
         AND (e.state IS NULL OR e.state <> 'filtered')
       ORDER BY COALESCE(i.published_at, i.created_at) DESC`,
    )
    .all(roleId, roleId) as Array<Record<string, unknown>>;
  return rows.map((r) => {
    const state = (r.state as string | undefined) ?? "pending";
    const sources = db
      .prepare(
        "SELECT s.title AS label, re.url AS url FROM raw_entries re JOIN sources s ON s.id = re.source_id WHERE re.item_id = ? ORDER BY re.discovered_at",
      )
      .all(r.id as string) as Array<{ label: string; url: string }>;
    return {
      id: r.id as string,
      title: r.title as string,
      score: (r.score as number | null) ?? null,
      actionNote: (r.action_note as string | null) ?? null,
      sources: sources.length > 0 ? sources : [{ label: "来源", url: "#" }],
      publishedAt: (r.published_at as string | null) ?? null,
      state: state === "scored" ? "scored" : state === "failed" ? "failed" : "pending",
      disposition: (r.disposition as string | null) as DeckCardRow["disposition"],
      favorite: r.favorite === 1,
    };
  });
}

/** 战区高优阈值（epic-11）：NULL=全局 4。 */
export function getRoleThreshold(db: Db, roleId: string): number {
  const row = db
    .prepare("SELECT COALESCE(score_threshold, 4) AS threshold FROM roles WHERE id = ?")
    .get(roleId) as { threshold: number } | undefined;
  return row?.threshold ?? 4;
}

/** AD-15 计数端点真值：scored∧≥阈值∧非归档∧无 read_state 行；预算/源健康随行。 */
export function deckCounts(db: Db, now: string): {
  theaters: Record<string, { highUnread: number }>;
  sourceUnhealthy: number;
  budgetPaused: boolean;
} {
  const roles = db
    .prepare("SELECT id, COALESCE(score_threshold, 4) AS threshold FROM roles WHERE is_active = 1")
    .all() as Array<{ id: string; threshold: number }>;
  const theaters: Record<string, { highUnread: number }> = {};
  for (const r of roles) {
    const row = db
      .prepare(
        `SELECT COUNT(*) AS n FROM evaluations e
         JOIN items i ON i.id = e.item_id
         WHERE e.role_id = ? AND e.state = 'scored' AND e.score >= ? AND i.archived_on_arrival = 0
           AND NOT EXISTS (SELECT 1 FROM read_state rs WHERE rs.item_id = e.item_id AND rs.role_id = e.role_id)`,
      )
      .get(r.id, r.threshold) as { n: number };
    theaters[r.id] = { highUnread: row.n };
  }
  const sourceUnhealthy = (
    db.prepare("SELECT COUNT(*) AS n FROM source_health WHERE is_healthy = 0").get() as { n: number }
  ).n;
  return { theaters, sourceUnhealthy, budgetPaused: isLlmBudgetPaused(db, now) };
}

/** 设置（FR-26）：免打扰窗口存 preferences（AD-13）。 */
export function getPreference(db: Db, key: string): string | null {
  const row = db.prepare("SELECT value FROM preferences WHERE key = ?").get(key) as { value: string } | undefined;
  return row?.value ?? null;
}

export function setPreference(db: Db, key: string, value: string): void {
  db.prepare(
    "INSERT INTO preferences (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ).run(key, value);
}
