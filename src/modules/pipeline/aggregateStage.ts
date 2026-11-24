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

  for (const entry of pending) {
    const archived = entry.archived_on_arrival === 1;
    let vector: number[] | null = null;
    let usage: { inputTokens: number; outputTokens: number } | null = null;

    if (deps.embed && vecOk && !archived) {
      // 降级语义扩展（2026-11-24 智谱 429 现场）：运行时失败（限流/超时/网络）同「embed 不可用」，
      // 该条降级 1:1 无向量，不炸 job；fan-out 照常（评估质量不受归并影响）。
      try {
        const r = await deps.embed.embed(`${entry.title ?? ""}\n${entry.body_text ?? ""}`.slice(0, 4000));
        vector = r.vector;
        usage = r.usage;
        // AD-7 台账：append-only，仅 INSERT
        db.prepare(
          "INSERT INTO usage_log (id, caller, role_id, model, input_tokens, output_tokens, created_at) VALUES (?, 'aggregate', NULL, ?, ?, ?, ?)",
        ).run(ulid(), (deps.embed as { model?: string }).model ?? "embedding-3", usage.inputTokens, usage.outputTokens, deps.now);
        out.usageRows += 1;
      } catch (e) {
        logEvent({ module: "pipeline", stage: "aggregate.embed", level: "warn", itemId: entry.id, event: "degraded-1to1", reason: String(e).slice(0, 200) });
      }
    }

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
