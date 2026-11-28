import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Db } from "../src/shared/db/connection";

// 缝 A：补算链（epic-7 票 02）——真 SQLite + fixture embedMany 端口。429 期降级条目的自愈闭环。
const NOW = "2026-01-03T00:00:00.000Z";

let dir: string;
let db: Db;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "octopus-reembed-"));
  const { openDb } = await import("../src/shared/db/connection");
  const { runMigrations } = await import("../src/shared/db/migrate");
  db = openDb(join(dir, "reembed.db"), { allowExtension: true });
  runMigrations(db);
});

afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

function insertItem(id: string, withEmbedding = false, archived = false) {
  const vec = Array.from({ length: 2048 }, (_, i) => (withEmbedding ? (i === 3 ? 1 : 0.01) : null));
  db.prepare(
    "INSERT INTO items (id, title, body_clean, published_at, archived_on_arrival, embedding, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
  ).run(id, `T-${id}`, `B-${id}`, NOW, archived ? 1 : 0, archived ? null : (withEmbedding ? JSON.stringify(vec) : null), NOW);
}

function fixtureEmbed() {
  let calls = 0;
  const sizes: number[] = [];
  return {
    model: "test-embed",
    async embedMany(texts: string[]) {
      calls++;
      sizes.push(texts.length);
      return { vectors: texts.map((_, i) => Array.from({ length: 2048 }, (_, j) => (j === i ? 1 : 0.01))), usage: { inputTokens: 5 * texts.length, outputTokens: 0 } };
    },
    calls() {
      return calls;
    },
    sizes() {
      return sizes;
    },
  };
}

describe("aggregate.reembed 补算（epic-7 票 02：429 期降级条目自愈）", () => {
  it("null 向量条目补算：embedding 落列、items_vec 镜像、usage 每批一行", async () => {
    const { ensureVec } = await import("../src/shared/db/vec");
    if (!ensureVec(db)) {
      console.warn("sqlite-vec 不可用，跳过补算用例");
      return;
    }
    insertItem("i1");
    insertItem("i2");
    insertItem("i3", true); // 已有向量：不重嵌
    const { runReembed } = await import("../src/modules/pipeline/reembedStage");
    const { createMeteredEmbedding } = await import("../src/shared/ports/metering");
    const transport = fixtureEmbed();
    const embed = createMeteredEmbedding(db, transport);
    const r = await runReembed(db, { embed, now: NOW });
    expect(r.reembedded).toBe(2);
    const rows = db.prepare("SELECT id, embedding FROM items ORDER BY id").all() as Array<{ id: string; embedding: unknown }>;
    for (const row of rows) expect(row.embedding).not.toBeNull(); // 含原有 i3 不动
    const vecRows = db.prepare("SELECT COUNT(*) AS n FROM items_vec").get() as { n: number };
    expect(vecRows.n).toBe(2); // 重嵌的两条 items_vec 镜像（i3 直插未走 vec 路径，不归补算管）
    expect(r.usageRows).toBe(1); // 一批
    const usage = db.prepare("SELECT caller, input_tokens FROM usage_log").all() as Array<{ caller: string; input_tokens: number }>;
    expect(usage[0]).toMatchObject({ caller: "aggregate", input_tokens: 10 });
    // 幂等重跑：无 null → 零调用
    const r2 = await runReembed(db, { embed, now: NOW });
    expect(r2.reembedded).toBe(0);
    expect(transport.calls()).toBe(1);
  });

  it("块失败跳过该批继续：11 条 → 首批(10)失败、次批(1)成功，部分进度 OK", async () => {
    const { ensureVec } = await import("../src/shared/db/vec");
    if (!ensureVec(db)) {
      console.warn("sqlite-vec 不可用，跳过补算用例");
      return;
    }
    for (let i = 0; i < 11; i++) insertItem(`i${i}`);
    const { runReembed } = await import("../src/modules/pipeline/reembedStage");
    const { createMeteredEmbedding } = await import("../src/shared/ports/metering");
    let calls = 0;
    const embed = createMeteredEmbedding(db, {
      model: "test-embed",
      async embedMany(texts: string[]) {
        calls++;
        if (calls === 1) throw new Error("embedding HTTP 429");
        return { vectors: texts.map(() => Array.from({ length: 2048 }, () => 0.02)), usage: { inputTokens: 5, outputTokens: 0 } };
      },
    });
    const r = await runReembed(db, { embed, now: NOW }); // 不得抛
    expect(r.reembedded).toBe(1); // 次批成功
    expect(r.degraded).toBe(10); // 首批降级留待下次
    expect(r.usageRows).toBe(1);
    const nulls = db.prepare("SELECT COUNT(*) AS n FROM items WHERE embedding IS NULL").get() as { n: number };
    expect(nulls.n).toBe(10); // 部分进度：下次/手动再来
  });

  it("无 embed 或零 null 条目 → 早退零调用", async () => {
    insertItem("i9", true);
    const { runReembed } = await import("../src/modules/pipeline/reembedStage");
    const { createMeteredEmbedding } = await import("../src/shared/ports/metering");
    const transport = fixtureEmbed();
    const embed = createMeteredEmbedding(db, transport);
    const r1 = await runReembed(db, { embed: null, now: NOW });
    expect(r1.reembedded).toBe(0);
    const r2 = await runReembed(db, { embed, now: NOW });
    expect(r2.reembedded).toBe(0);
    expect(transport.calls()).toBe(0);
  });
});

describe("submitReembed 手动端点投递面（command 只 INSERT，AD-2/AD-5）", () => {
  it("INSERT pending、分钟级独立 dedupe 不撞每日自产键；同分钟重复 → queued:false", async () => {
    const { submitReembed } = await import("../src/modules/command/submit");
    const r1 = submitReembed(db, NOW);
    expect(r1.queued).toBe(true);
    const row = db
      .prepare("SELECT type, status, dedupe_key FROM jobs WHERE type='aggregate.reembed'")
      .get() as { type: string; status: string; dedupe_key: string };
    expect(row.status).toBe("pending");
    expect(row.dedupe_key).toContain("reembed:2026-01-03:manual:"); // LOCAL_TZ 日 + 分钟
    const r2 = submitReembed(db, NOW);
    expect(r2.queued).toBe(false); // 同分钟幂等
  });
});
