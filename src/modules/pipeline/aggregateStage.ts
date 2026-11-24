import { ulid } from "ulidx";
import type { Db } from "../../shared/db/connection";
import { ensureVec, vecInsert, vecNearest } from "../../shared/db/vec";
import type { EmbeddingPort } from "../../shared/ports/embedding";
import { logEvent } from "../../shared/platform/log";

/**
 * 聚合 stage（AD-14）：待归并 = raw_entries.item_id IS NULL。
 * 相似度路径（有 embed + vec）：向量 KNN 距离 ≤0.10 并入已有 item（item_sources 追加，
 * item id 稳定，canonical 不动摇）；否则 1:1 生成新 item（AD-14 原生路径）。
 * 无 key / 扩展失败 → 全 1:1（grill 决议 2026-11-24），零 embedding 调用零记账。
 * AD-17：archived_on_arrival 条目不进活跃窗口——跳过相似度、直接 1:1 且不入向量表。
 * 计量（AD-7）：每次真实 embedding 调用插一行 usage_log（caller=aggregate）。
 */

export const EMBED_BATCH_SIZE = 10; // 批量嵌入：一次 API 多条 input（epic-7 票 01，请求数 /N）
const SIMILARITY_MAX_DISTANCE = 0.1; // cosine distance；阈值调参属 Deferred

export interface AggregateResult {
  merged: number; // 并入已有 item 的条目数
  created: number; // 1:1 新建 item 的条目数
  usageRows: number;
  itemIds: string[]; // 本 tick 涉及的 items（fan-out 评估用，FR-21）
}

export async function runAggregation(
  db: Db,
  deps: { embed?: EmbeddingPort | null; now: string },
): Promise<AggregateResult> {
  const vecOk = deps.embed ? ensureVec(db) : false;
  const pending = db
    .prepare(
      "SELECT id, title, body_text, published_at, archived_on_arrival FROM raw_entries WHERE item_id IS NULL ORDER BY discovered_at, id",
    )
    .all() as Array<{
    id: string;
    title: string | null;
    body_text: string | null;
    published_at: string | null;
    archived_on_arrival: number;
  }>;

  const out: AggregateResult = { merged: 0, created: 0, usageRows: 0, itemIds: [] };

  // 批量嵌入（epic-7 票 01）：非归档条目按 EMBED_BATCH_SIZE 分块，一次 API 多条 input（请求数 /N）。
  // 降级语义（2026-11-24 智谱 429 现场，扩展为批级）：批失败 → 该批全 1:1 无向量、零记账，不炸 job。
  const vectorByEntry = new Map<string, number[]>();
  if (deps.embed && vecOk) {
    const embeddable = pending.filter((e) => e.archived_on_arrival === 0);
    for (let i = 0; i < embeddable.length; i += EMBED_BATCH_SIZE) {
      const batch = embeddable.slice(i, i + EMBED_BATCH_SIZE);
      try {
        const r = await deps.embed.embedMany(batch.map((e) => `${e.title ?? ""}\n${e.body_text ?? ""}`.slice(0, 4000)));
        batch.forEach((e, idx) => vectorByEntry.set(e.id, r.vectors[idx]));
        // AD-7 台账：append-only，仅 INSERT（每成功批一行，inputTokens=批合计）
        db.prepare(
          "INSERT INTO usage_log (id, caller, role_id, model, input_tokens, output_tokens, created_at) VALUES (?, 'aggregate', NULL, ?, ?, ?, ?)",
        ).run(ulid(), (deps.embed as { model?: string }).model ?? "embedding-3", r.usage.inputTokens, r.usage.outputTokens, deps.now);
        out.usageRows += 1;
      } catch (e) {
        logEvent({
          module: "pipeline", stage: "aggregate.embed", level: "warn",
          event: "batch-degraded-1to1", size: batch.length, reason: String(e).slice(0, 200),
        });
      }
    }
  }

  for (const entry of pending) {
    const archived = entry.archived_on_arrival === 1;
    const vector = vectorByEntry.get(entry.id) ?? null;

    // 相似度归并（活跃窗口内的非归档条目才可被并入）
    if (vector) {
      const near = vecNearest(db, vector).find((n) => n.distance <= SIMILARITY_MAX_DISTANCE);
      const target = near
        ? (db.prepare("SELECT id FROM items WHERE id = ? AND archived_on_arrival = 0").get(near.itemId) as
            | { id: string }
            | undefined)
        : undefined;
      if (target) {
        db.prepare("INSERT OR IGNORE INTO item_sources (item_id, raw_entry_id, created_at) VALUES (?, ?, ?)").run(
          target.id,
          entry.id,
          deps.now,
        );
        db.prepare("UPDATE raw_entries SET item_id = ? WHERE id = ?").run(target.id, entry.id);
        out.merged += 1;
        out.itemIds.push(target.id);
        continue;
      }
    }

    // 1:1 新建（无向量 / 无匹配 / 归档条目）
    const itemId = ulid();
    db.prepare(
      "INSERT INTO items (id, title, body_clean, published_at, archived_on_arrival, embedding, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    ).run(
      itemId,
      entry.title ?? entry.id,
      entry.body_text,
      entry.published_at,
      archived ? 1 : 0,
      vector ? Buffer.from(new Float32Array(vector).buffer) : null,
      deps.now,
    );
    db.prepare("INSERT INTO item_sources (item_id, raw_entry_id, created_at) VALUES (?, ?, ?)").run(
      itemId,
      entry.id,
      deps.now,
    );
    db.prepare("UPDATE raw_entries SET item_id = ? WHERE id = ?").run(itemId, entry.id);
    if (vector && !archived) vecInsert(db, itemId, vector);
    out.created += 1;
    out.itemIds.push(itemId);
  }

  if (pending.length > 0) {
    logEvent({
      module: "pipeline",
      stage: "aggregate.tick",
      pending: pending.length,
      merged: out.merged,
      created: out.created,
    });
  }
  return out;
}

/** 桥接（fetch 聚合尾调用）：活跃幕僚 × 本 tick items → evaluate.item 入队（FR-21，动态引避环）。 */
export async function fanOutViaStage(db: Db, itemIds: string[], now: string): Promise<number> {
  if (itemIds.length === 0) return 0;
  const { fanOutEvaluations } = await import("./evaluateStage");
  return fanOutEvaluations(db, itemIds, now);
}
