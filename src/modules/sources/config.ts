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

/** 管理页列表（只读 join 运行时健康；R5/FR-16）。 */
export function listSources(db: Db): Array<{
  id: string;
  kind: string;
  title: string;
  url: string;
  isPaused: boolean;
  isHealthy: boolean;
  consecutiveFailures: number;
  lastOkAt: string | null;
  nextFetchAt: string | null;
}> {
  return db
    .prepare(
      `SELECT s.id, s.kind, s.title, s.url, s.is_paused,
              COALESCE(h.is_healthy, 1) AS is_healthy,
              COALESCE(h.consecutive_failures, 0) AS consecutive_failures,
              h.last_ok_at, h.next_fetch_at
       FROM sources s LEFT JOIN source_health h ON h.source_id = s.id
       ORDER BY s.created_at, s.id`,
    )
    .all()
    .map((r: any) => ({
      id: r.id,
      kind: r.kind,
      title: r.title,
      url: r.url,
      isPaused: r.is_paused === 1,
      isHealthy: r.is_healthy === 1,
      consecutiveFailures: r.consecutive_failures,
      lastOkAt: r.last_ok_at ?? null,
      nextFetchAt: r.next_fetch_at ?? null,
    }));
}

/** 顶栏警示数据（FR-16）：不健康源计数——指挥台 epic-4 直接渲染。 */
export function unhealthyCount(db: Db): number {
  const r = db
    .prepare("SELECT COUNT(*) AS n FROM source_health WHERE is_healthy = 0")
    .get() as { n: number };
  return r.n;
}
