import { ulid } from "ulidx";
import type { Db } from "../../shared/db/connection";
import { SOURCE_KINDS, type SourceKind } from "../../shared/db/schema";

/**
 * sources 表唯一写者（AD-5：sources 模块=纯订阅配置面）。
 * 运行时健康/调度态（source_health）归 pipeline 写——本模块不碰。
 */
export interface SourceInput {
  kind: SourceKind;
  title: string;
  url: string;
  isPaused?: boolean;
  now: string;
}

export function assertKind(kind: string): asserts kind is SourceKind {
  if (!SOURCE_KINDS.includes(kind as SourceKind)) {
    throw new Error(`未知源类型 ${kind} — 合法值：${SOURCE_KINDS.join("/")}`);
  }
}

export function createSource(db: Db, input: SourceInput): { id: string } {
  assertKind(input.kind);
  const id = ulid();
  db.prepare(
    "INSERT INTO sources (id, kind, title, url, is_paused, created_at) VALUES (?, ?, ?, ?, ?, ?)",
  ).run(id, input.kind, input.title, input.url, input.isPaused ? 1 : 0, input.now);
  return { id };
}

export function updateSource(
  db: Db,
  id: string,
  patch: { title?: string; url?: string; isPaused?: boolean },
): void {
  const cur = db.prepare("SELECT title, url, is_paused FROM sources WHERE id = ?").get(id) as
    | { title: string; url: string; is_paused: number }
    | undefined;
  if (!cur) throw new Error(`源不存在：${id}`);
  db.prepare("UPDATE sources SET title=?, url=?, is_paused=? WHERE id=?").run(
    patch.title ?? cur.title,
    patch.url ?? cur.url,
    (patch.isPaused ?? cur.is_paused === 1) ? 1 : 0,
    id,
  );
}

/** 删源不删情报（R5）：raw_entries.source_id ON DELETE SET NULL 承担，items/item_sources 不动。 */
export function deleteSource(db: Db, id: string): void {
  db.prepare("DELETE FROM sources WHERE id = ?").run(id);
}
