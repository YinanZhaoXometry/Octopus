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

function fakeEmbed() {
  const vec = (seed: number) => Array.from({ length: 2048 }, (_, i) => (i === seed ? 1 : 0.01));
  let calls = 0;
  return {
    model: "test-embed",
    async embed(text: string) {
      calls++;
      const seed = text.includes("similar") ? 7 : 9;
      return { vector: vec(seed), usage: { inputTokens: 5, outputTokens: 0 } };
    },
    calls() {
      return calls;
    },
  };
}

describe("聚合 stage（AD-14 身份稳定 + AD-17 窗口 + AD-7 计量）", () => {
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
    const embed = fakeEmbed();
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
    // AD-7 计量：每次真实调用一行（A/B/C 各一）
    const usage = db.prepare("SELECT caller, model, input_tokens FROM usage_log").all() as Array<{ caller: string; model: string; input_tokens: number }>;
    expect(usage).toHaveLength(3);
    expect(usage.every((u) => u.caller === "aggregate" && u.model === "test-embed" && u.input_tokens === 5)).toBe(true);
  });
});

describe("embed 运行时失败降级（智谱 429 现场 2026-11-24：单条失败不得炸 job）", () => {
  it("embed 抛错 → 该条降级 1:1（embedding null）、零记账、聚合照常完成", async () => {
    insertRaw("https://a.example.com/x", FRESH_A);
    insertRaw("https://b.example.com/y", FRESH_A);
    const { runAggregation } = await import("../src/modules/pipeline/aggregateStage");
    const embed = { model: "test-embed", async embed() { throw new Error("embedding HTTP 429"); } };
    const r = await runAggregation(db, { embed, now: NOW }); // 不得抛——fetch.tick 曾因此整体失败
    expect(r.created).toBe(2);
    const rows = db.prepare("SELECT id, embedding FROM items").all() as Array<{ id: string; embedding: unknown }>;
    expect(rows).toHaveLength(2);
    for (const row of rows) expect(row.embedding).toBeNull();
    expect(r.usageRows).toBe(0); // 失败零记账
    expect(r.itemIds).toHaveLength(2); // fan-out 照常：降级条目照样可评估
  });
});
