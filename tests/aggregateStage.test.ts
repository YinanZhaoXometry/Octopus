import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Db } from "../src/shared/db/connection";

// 缝 A + fake EmbeddingPort 注入（AD-3）：DB 真跑，向量可控。
const NOW = "2026-01-03T00:00:00.000Z";
const FRESH_A = "2026-01-02T20:00:00.000Z";
const FRESH_B = "2026-01-02T22:00:00.000Z";

let dir: string;
let db: Db;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "octopus-agg-"));
  const { openDb } = await import("../src/shared/db/connection");
  const { runMigrations } = await import("../src/shared/db/migrate");
  db = openDb(join(dir, "agg.db"), { allowExtension: true });
  runMigrations(db);
});

afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

function insertRaw(url: string, publishedAt: string | null, archived = false) {
  db.prepare(
    "INSERT INTO raw_entries (id, url_hash, url, title, body_text, published_at, discovered_at, archived_on_arrival) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
  ).run(url, `hash-${url}`, url, `Title ${url}`, `Body ${url}`, publishedAt, NOW, archived ? 1 : 0);
}

function fakeEmbedTransport() {
  const vec = (seed: number) => Array.from({ length: 2048 }, (_, i) => (i === seed ? 1 : 0.01));
  let calls = 0;
  const batchSizes: number[] = [];
  return {
    model: "test-embed",
    async embedMany(texts: string[]) {
      calls++;
      batchSizes.push(texts.length);
      return {
        vectors: texts.map((t) => vec(t.includes("similar") ? 7 : [...t].reduce((a, c) => a + c.charCodeAt(0), 0) % 2048 || 42)), // 相异向量：同批不误归并
        usage: { inputTokens: 5 * texts.length, outputTokens: 0 },
      };
    },
    calls() {
      return calls;
    },
    batchSizes() {
      return batchSizes;
    },
  };
}

describe("聚合 stage（AD-14 身份稳定 + AD-17 窗口 + AD-7 计量 + epic-7 按批）", () => {
  it("无 embed → 全 1:1 降级：归档标记随行，零 embedding 调用零记账", async () => {
    insertRaw("https://a.example.com/x", FRESH_A);
    insertRaw("https://old.example.com/y", "2025-11-01T00:00:00.000Z", true);
    const { runAggregation } = await import("../src/modules/pipeline/aggregateStage");
    const r = await runAggregation(db, { embed: null, now: NOW });
    expect(r.created).toBe(2);
    expect(r.merged).toBe(0);
    expect(r.usageRows).toBe(0);
    const n = db.prepare("SELECT COUNT(*) AS n FROM usage_log").get() as { n: number };
    expect(n.n).toBe(0);
    const items = db.prepare("SELECT archived_on_arrival FROM items ORDER BY title").all() as Array<{ archived_on_arrival: number }>;
    expect(items.map((i) => i.archived_on_arrival).sort()).toEqual([0, 1]);
    // AD-14 成员关系与回填
    const orphans = db.prepare("SELECT COUNT(*) AS n FROM raw_entries WHERE item_id IS NULL").get() as { n: number };
    expect(orphans.n).toBe(0);
    const pairs = db.prepare("SELECT COUNT(*) AS n FROM item_sources").get() as { n: number };
    expect(pairs.n).toBe(2);
  });

  it("有 embed + vec：同向量并入同一 item（身份稳定、canonical=最早发布）；异向量新建；重跑幂等", async () => {
    const { ensureVec } = await import("../src/shared/db/vec");
    if (!ensureVec(db)) {
      console.warn("sqlite-vec 不可用，跳过相似度路径（降级路径已被上一用例覆盖）");
      return;
    }
    const { runAggregation } = await import("../src/modules/pipeline/aggregateStage");
    const { createMeteredEmbedding } = await import("../src/shared/ports/metering");
    const transport = fakeEmbedTransport();
    const embed = createMeteredEmbedding(db, transport);
    // A（早发布，similar 簇）→ 新建
    insertRaw("https://a.example.com/similar-1", FRESH_A);
    await runAggregation(db, { embed, now: NOW });
    // B（晚发布，同簇文本）→ 并入 A 的 item（合并发生在这一轮）
    insertRaw("https://b.example.com/similar-2", FRESH_B);
    const r2 = await runAggregation(db, { embed, now: NOW });
    // C（不同簇）→ 新建
    insertRaw("https://c.example.com/different", FRESH_B);
    const r3 = await runAggregation(db, { embed, now: NOW });

    expect(r2.merged).toBe(1); // B 并入
    expect(r2.created).toBe(0);
    expect(r3.merged).toBe(0);
    expect(r3.created).toBe(1); // C 新建
    const items = db.prepare("SELECT id, title, published_at FROM items ORDER BY published_at").all() as Array<{
      id: string;
      title: string;
      published_at: string;
    }>;
    expect(items).toHaveLength(2);
    const cluster = items.find((i) => i.published_at === FRESH_A)!;
    expect(cluster.title).toContain("similar-1"); // canonical = 最早发布成员
    const members = db.prepare("SELECT COUNT(*) AS n FROM item_sources WHERE item_id=?").get(cluster.id) as { n: number };
    expect(members.n).toBe(2); // 身份稳定：两成员同 item
    // 重跑幂等：无待归并行，零变化
    const r4 = await runAggregation(db, { embed, now: NOW });
    expect(r4.merged).toBe(0);
    expect(r4.created).toBe(0);
    // AD-7 计量：每成功批一行（A/B/C 三次聚合各一批，inputTokens=5×1）
    const usage = db.prepare("SELECT caller, model, input_tokens FROM usage_log").all() as Array<{ caller: string; model: string; input_tokens: number }>;
    expect(usage).toHaveLength(3);
    expect(usage.every((u) => u.caller === "aggregate" && u.model === "test-embed" && u.input_tokens === 5)).toBe(true);
  });

  it("11 条 pending → 恰好两批（10+1）：请求数 /N、usage 每批一行、tokens 合计", async () => {
    const { ensureVec } = await import("../src/shared/db/vec");
    if (!ensureVec(db)) {
      console.warn("sqlite-vec 不可用，跳过批量用例（批级逻辑由纯聚合断言覆盖）");
      return;
    }
    for (let i = 0; i < 11; i++) insertRaw(`https://x.example.com/${i}`, FRESH_A);
    const { runAggregation } = await import("../src/modules/pipeline/aggregateStage");
    const { createMeteredEmbedding } = await import("../src/shared/ports/metering");
    const transport = fakeEmbedTransport();
    const embed = createMeteredEmbedding(db, transport);
    const r = await runAggregation(db, { embed, now: NOW });
    expect(r.created).toBe(11);
    expect(transport.calls()).toBe(2); // 11 条 → 10+1 两批，不是 11 次请求
    expect(transport.batchSizes()).toEqual([10, 1]);
    expect(r.usageRows).toBe(2);
    const usage = db.prepare("SELECT input_tokens FROM usage_log").all() as Array<{ input_tokens: number }>;
    expect(usage.map((u) => u.input_tokens)).toEqual([50, 5]); // 每批合计
  });

  it("归档条目跳过嵌入（不进批、零向量 1:1），非归档照常分批", async () => {
    const { ensureVec } = await import("../src/shared/db/vec");
    if (!ensureVec(db)) {
      console.warn("sqlite-vec 不可用，跳过归档用例");
      return;
    }
    insertRaw("https://old.example.com/z", "2025-11-01T00:00:00.000Z", true);
    insertRaw("https://a.example.com/fresh", FRESH_A);
    const { runAggregation } = await import("../src/modules/pipeline/aggregateStage");
    const { createMeteredEmbedding } = await import("../src/shared/ports/metering");
    const transport = fakeEmbedTransport();
    const embed = createMeteredEmbedding(db, transport);
    await runAggregation(db, { embed, now: NOW });
    expect(transport.batchSizes()).toEqual([1]); // 归档的没进批
    const rows = db.prepare("SELECT embedding, archived_on_arrival FROM items").all() as Array<{ embedding: unknown; archived_on_arrival: number }>;
    const old = rows.find((r) => r.archived_on_arrival === 1)!;
    expect(old.embedding).toBeNull(); // 归档条目零向量（AD-17 语义不变）
  });

  it("批级失败 → 该批全 1:1（null 向量）、零记账，其余批照常", async () => {
    const { ensureVec } = await import("../src/shared/db/vec");
    if (!ensureVec(db)) {
      console.warn("sqlite-vec 不可用，跳过批级降级用例");
      return;
    }
    for (let i = 0; i < 11; i++) insertRaw(`https://y.example.com/${i}`, FRESH_A);
    const { runAggregation } = await import("../src/modules/pipeline/aggregateStage");
    const { createMeteredEmbedding } = await import("../src/shared/ports/metering");
    let calls = 0;
    const embed = createMeteredEmbedding(db, {
      model: "test-embed",
      async embedMany(texts: string[]) {
        calls++;
        if (calls === 1) throw new Error("embedding HTTP 429"); // 第一批（10 条）失败
        return { vectors: texts.map(() => Array.from({ length: 2048 }, () => 0.01)), usage: { inputTokens: 5, outputTokens: 0 } };
      },
    });
    const r = await runAggregation(db, { embed, now: NOW }); // 不得抛
    expect(r.created).toBe(11);
    const rows = db.prepare("SELECT embedding FROM items").all() as Array<{ embedding: unknown }>;
    const nulls = rows.filter((x) => x.embedding === null).length;
    const vecs = rows.filter((x) => x.embedding !== null).length;
    expect(nulls).toBe(10); // 失败批整块降级
    expect(vecs).toBe(1); // 成功批照常
    expect(r.usageRows).toBe(1); // 只记成功批
  });
});
