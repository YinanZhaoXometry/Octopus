import { ulid } from "ulidx";
import type { Db } from "../../shared/db/connection";
import { urlHash } from "../../shared/db/url";
import { envInt } from "../../shared/platform/env";
import { parseFeed } from "./feeds";
import { enrichShortBodies, FULLTEXT_MIN_BODY_CHARS, type PendingFulltext } from "./fulltext";
import type { FetcherPort } from "../../shared/ports/fetcher";

/**
 * fetch.tick stage（R6/FR-18~19，AD-1 幂等变换器：读"待抓"源，写 raw_entries 与 source_health）。
 * 调度运行态写在 source_health（AD-5）；每源处理互不影响，单源失败不断全局。
 */

export const FETCH_INTERVAL_MIN_DEFAULT = 30;
const SOURCE_FLOOR_MIN = 5; // 单源间隔下限（R5 抓取纪律），常量：间隔再小也不许戳穿
const BACKOFF_CAP_MIN = 720;
const UNHEALTHY_AFTER = 5; // 连续 ≥5 次失败 → 不健康（R5）
export const OLD_DOC_HOURS = 48; // AD-17 旧档准入

export interface FetchTickResult {
  scanned: number;
  inserted: number; // 仅 raw_entries 新增；聚合产出另列（AD-14）
  aggregated: { merged: number; created: number; itemIds: string[] };
  failures: number;
  results: Array<{ sourceId: string; ok: boolean; inserted: number; nextDueAt: string; error?: string }>;
}

function plusMinutes(iso: string, min: number): string {
  return new Date(new Date(iso).getTime() + min * 60_000).toISOString();
}

function hoursBetween(aIso: string, bIso: string): number {
  return (new Date(bIso).getTime() - new Date(aIso).getTime()) / 3_600_000;
}

export async function runFetchTick(
  db: Db,
  deps: {
    fetcher: FetcherPort;
    embed?: import("../../shared/ports/embedding").EmbeddingPort | null;
    now: string;
  },
): Promise<FetchTickResult> {
  const interval = envInt("FETCH_INTERVAL_MIN", FETCH_INTERVAL_MIN_DEFAULT);
  const due = db
    .prepare(
      `SELECT s.id, s.kind, s.url, COALESCE(h.next_fetch_at, '1970-01-01T00:00:00.000Z') AS due
       FROM sources s LEFT JOIN source_health h ON h.source_id = s.id
       WHERE s.is_paused = 0 AND COALESCE(h.next_fetch_at, '1970-01-01T00:00:00.000Z') <= ?
       ORDER BY s.created_at`,
    )
    .all(deps.now) as Array<{ id: string; kind: string; url: string; due: string }>;

  const out: FetchTickResult = { scanned: due.length, inserted: 0, aggregated: { merged: 0, created: 0, itemIds: [] }, failures: 0, results: [] };
  const fulltextPending: PendingFulltext[] = [];

  for (const source of due) {
    let ok = true;
    let error: string | undefined;
    let inserted = 0;
    try {
      const res = await deps.fetcher.fetch(source.url);
      if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
      for (const entry of await parseFeed(source.kind as never, res.body)) {
        const archived = entry.publishedAt
          ? hoursBetween(entry.publishedAt, deps.now) > OLD_DOC_HOURS
          : false;
        const entryId = ulid();
        const r = db
          .prepare(
            `INSERT OR IGNORE INTO raw_entries
             (id, url_hash, url, source_id, title, body_text, published_at, discovered_at, archived_on_arrival)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            entryId,
            urlHash(entry.url),
            entry.url,
            source.id,
            entry.title,
            entry.body,
            entry.publishedAt,
            deps.now,
            archived ? 1 : 0,
          );
        inserted += r.changes;
        // 全文增灌（epic-6 票 02）：新入库且 feed 正文过短才抓原文；AD-17 旧档不值得抓
        if (r.changes > 0 && !archived && entry.body.length < FULLTEXT_MIN_BODY_CHARS) {
          fulltextPending.push({ id: entryId, url: entry.url });
        }
      }
    } catch (e) {
      ok = false;
      error = String(e).slice(0, 300);
    }

    // 健康度与调度态（R5）：成功复原清零；失败计数+退避；下限保护
    const prev = db
      .prepare("SELECT consecutive_failures FROM source_health WHERE source_id = ?")
      .get(source.id) as { consecutive_failures: number } | undefined;
    const failures = ok ? 0 : (prev?.consecutive_failures ?? 0) + 1;
    let nextDueAt: string;
    if (ok) {
      nextDueAt = plusMinutes(deps.now, Math.max(interval, SOURCE_FLOOR_MIN));
    } else {
      const backoff = Math.min(BACKOFF_CAP_MIN, 30 * 2 ** (failures - 1));
      nextDueAt = plusMinutes(deps.now, Math.max(backoff, SOURCE_FLOOR_MIN));
    }
    db.prepare(
      `INSERT INTO source_health
       (source_id, last_fetch_at, last_ok_at, consecutive_failures, is_healthy, next_fetch_at, last_error)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(source_id) DO UPDATE SET
         last_fetch_at=excluded.last_fetch_at,
         last_ok_at=CASE WHEN excluded.last_ok_at IS NOT NULL THEN excluded.last_ok_at ELSE source_health.last_ok_at END,
         consecutive_failures=excluded.consecutive_failures,
         is_healthy=excluded.is_healthy,
         next_fetch_at=excluded.next_fetch_at,
         last_error=excluded.last_error`,
    ).run(
      source.id,
      deps.now,
      ok ? deps.now : null,
      failures,
      failures < UNHEALTHY_AFTER ? 1 : 0,
      nextDueAt,
      ok ? null : (error ?? "unknown"),
    );

    out.inserted += inserted;
    if (!ok) out.failures += 1;
    out.results.push({ sourceId: source.id, ok, inserted, nextDueAt, error });
  }

  // 全文增灌先于聚合：聚合把 raw_entries 正文并进 items（canonical），embedding 也按全文算
  await enrichShortBodies(db, fulltextPending, deps.fetcher, deps.now);

  // AD-1 阶段交接经 DB：fetch 写 raw_entries(item_id NULL) → 聚合 stage 消费待归并行
  const { runAggregation, fanOutViaStage } = await import("./aggregateStage");
  out.aggregated = await runAggregation(db, { embed: deps.embed ?? null, now: deps.now });
  await fanOutViaStage(db, out.aggregated.itemIds, deps.now);

  return out;
}
