import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Db } from "../src/shared/db/connection";

// 缝 A + fake LLM 端口注入：粗筛零调用、回执零成本、重采样、预算触顶、unknown 不自动重发（FR-21~24, AD-4/AD-7）。
const NOW = "2026-01-03T00:00:00.000Z";
let dir: string;
let db: Db;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "octopus-eval-"));
  const { openDb } = await import("../src/shared/db/connection");
  const { runMigrations } = await import("../src/shared/db/migrate");
  db = openDb(join(dir, "eval.db"));
  runMigrations(db);
});

afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

function insertItem(id: string, title = "标题", body = "正文内容") {
  db.prepare(
    "INSERT INTO items (id, title, body_clean, created_at) VALUES (?, ?, ?, ?)",
  ).run(id, title, body, NOW);
}

function insertRole(id: string, keywords = "") {
  db.prepare(
    "INSERT INTO roles (id, name, goal, noise_keywords, compiled_system_prompt, prompt_version, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
  ).run(id, "R", "g", keywords, "系统提示词", "pv12345678", NOW, NOW);
}

function fakeTransport(responses: string[]) {
  const calls: string[] = [];
  return {
    model: "test-llm",
    calls,
    async chat(input: { system: string; user: string }) {
      calls.push(input.user);
      const text = responses[Math.min(calls.length - 1, responses.length - 1)]!;
      return { text, usage: { inputTokens: 100, outputTokens: 20 } };
    },
  };
}

const ROLE = { id: "role-1", promptVersion: "pv12345678" };

async function evaluate(
  item: { id: string; title?: string; body?: string } = { id: "i-1", title: "T", body: "B" },
  transport = fakeTransport([JSON.stringify({ score: 5, action_note: "ok" })]),
  origin: "realtime" | "backfill" = "realtime",
  retryUnknown = false,
) {
  const { createMeteredLlm } = await import("../src/shared/ports/metering");
  const { evaluateOne } = await import("../src/modules/pipeline/evaluator");
  const role = db.prepare("SELECT * FROM roles WHERE id=?").get(ROLE.id) as any;
  return evaluateOne(db, {
    llm: createMeteredLlm(db, transport),
    role: {
      id: role.id,
      compiledPrompt: role.compiled_system_prompt,
      promptVersion: role.prompt_version,
      noiseKeywords: role.noise_keywords,
    },
    item: { title: "T", body: "B", ...item },
    origin,
    retryUnknown,
    now: NOW,
  });
}

describe("评估引擎（FR-21~24 + AD-4/AD-7）", () => {
  it("合法输出 → scored 行（origin/prompt_version 入行）；usage_log 记账", async () => {
    insertRole(ROLE.id);
    insertItem("i-1");
    const llm = fakeTransport([JSON.stringify({ score: 5, action_note: "立即跟进" })]);
    const r = await evaluate(undefined, llm);
    expect(r.state).toBe("scored");
    const row = db.prepare("SELECT * FROM evaluations WHERE item_id='i-1'").get() as any;
    expect(row.score).toBe(5);
    expect(row.origin).toBe("realtime");
    expect(row.prompt_version).toBe("pv12345678");
    const usage = db.prepare("SELECT COUNT(*) AS n FROM usage_log WHERE caller='evaluate'").get() as { n: number };
    expect(usage.n).toBe(1);
  });

  it("action_note 超 40 字截断入库（FR-22）", async () => {
    insertRole(ROLE.id);
    insertItem("i-2");
    const llm = fakeTransport([JSON.stringify({ score: 4, action_note: "字".repeat(60) })]);
    await evaluate({ id: "i-2" }, llm);
    const row = db.prepare("SELECT action_note FROM evaluations WHERE item_id='i-2'").get() as any;
    expect(row.action_note.length).toBe(40);
  });

  it("schema 两次失败 → failed（重试一次，FR-22）；usage 记两行", async () => {
    insertRole(ROLE.id);
    insertItem("i-3");
    const llm = fakeTransport(["不是 JSON", "还不是 JSON"]);
    const r = await evaluate({ id: "i-3" }, llm);
    expect(r.state).toBe("failed");
    expect(llm.calls.length).toBe(2);
    const usage = db.prepare("SELECT COUNT(*) AS n FROM usage_log").get() as { n: number };
    expect(usage.n).toBe(2);
    const row = db.prepare("SELECT state FROM evaluations WHERE item_id='i-3'").get() as any;
    expect(row.state).toBe("failed");
  });

  it("粗筛命中降噪词表 → filtered、零 LLM 调用（FR-23）", async () => {
    insertRole(ROLE.id, "广告\n促销");
    insertItem("i-4", "双十一大促销", "全场广告折扣");
    const llm = fakeTransport([JSON.stringify({ score: 5, action_note: "x" })]);
    const r = await evaluate({ id: "i-4", title: "双十一大促销", body: "全场广告折扣" }, llm);
    expect(r.state).toBe("filtered");
    expect(llm.calls.length).toBe(0);
    const row = db.prepare("SELECT state, score FROM evaluations WHERE item_id='i-4'").get() as any;
    expect(row.state).toBe("filtered");
    expect(row.score).toBeNull();
  });

  it("数据位截断 4000 字（AD-4/FR-24）；正文不进指令位（组装器形状）", async () => {
    insertRole(ROLE.id);
    insertItem("i-5", "T", "长".repeat(5000));
    const llm = fakeTransport([JSON.stringify({ score: 2, action_note: "ok" })]);
    await evaluate({ id: "i-5", title: "T", body: "长".repeat(5000) }, llm);
    expect(llm.calls[0].length).toBeLessThan(5000);
    expect(llm.calls[0]).toContain("长".repeat(100));
  });

  it("回执命中：同输入第二次评估零 LLM 调用、答案复用（AD-7）", async () => {
    insertRole(ROLE.id);
    insertItem("i-6");
    const llm = fakeTransport([JSON.stringify({ score: 5, action_note: "首采" })]);
    await evaluate({ id: "i-6" }, llm);
    // 重置评估（模拟重评）后重跑：回执 completed 命中
    db.exec("DELETE FROM evaluations WHERE item_id='i-6'");
    const llm2 = fakeTransport([]);
    const r2 = await evaluate({ id: "i-6" }, llm2);
    expect(r2.state).toBe("scored");
    expect(llm2.calls.length).toBe(0);
    const row = db.prepare("SELECT score FROM evaluations WHERE item_id='i-6'").get() as any;
    expect(row.score).toBe(5);
  });

  it("边界重采样：首采 3 → 二采 4 → 存 floor(3.5)=3（不高优，FR-22）；(4,4)→4", async () => {
    insertRole(ROLE.id);
    insertItem("i-7");
    const llm = fakeTransport([JSON.stringify({ score: 3, action_note: "a" }), JSON.stringify({ score: 4, action_note: "b" })]);
    const r = await evaluate({ id: "i-7", title: "T7", body: "B7" }, llm);
    expect(r.state).toBe("scored");
    expect((db.prepare("SELECT score FROM evaluations WHERE item_id='i-7'").get() as any).score).toBe(3);
    expect(llm.calls.length).toBe(2);
    insertItem("i-8");
    const llm2 = fakeTransport([JSON.stringify({ score: 4, action_note: "a" }), JSON.stringify({ score: 4, action_note: "b" })]);
    await evaluate({ id: "i-8", title: "T8", body: "B8" }, llm2);
    expect((db.prepare("SELECT score FROM evaluations WHERE item_id='i-8'").get() as any).score).toBe(4);
  });

  it("回执 pending 新鲜 → 跳过不调用；pending 超 30 分钟视同 unknown → failed 且不自动重发（AD-7）", async () => {
    insertRole(ROLE.id);
    insertItem("i-9");
    const { ulid } = await import("ulidx");
    db.prepare(
      "INSERT INTO llm_receipts (id, logic_key, caller, status, model, created_at) VALUES (?, ?, 'evaluate', 'pending', 'm', ?)",
    ).run(ulid(), "evaluate:role-1:pv12345678:" + (await import("node:crypto")).createHash("sha256").update("系统提示词" + "标题：T\n正文：B").digest("hex") + ":a0", NOW);
    const llm = fakeTransport([]);
    const r = await evaluate({ id: "i-9" }, llm);
    expect(llm.calls.length).toBe(0);
    // pending 30 分钟内：跳过（无评估行落库， job 侧按完成处理）
    expect(r.state).toBe("skipped");

    // stale → unknown 视角：failed，不重发
    const old = "2025-12-02T00:00:00.000Z";
    db.exec(`UPDATE llm_receipts SET created_at='${old}'`);
    insertItem("i-10");
    const r2 = await evaluate({ id: "i-10" }, llm); // 同输入 T/B → 命中同一 stale 回执
    expect(llm.calls.length).toBe(0);
    expect(r2.state).toBe("failed");
  });

  it("预算触顶：抛 BudgetPaused 且零调用；次日窗口内恢复（FR-23）", async () => {
    process.env.LLM_DAILY_TOKEN_BUDGET = "100";
    try {
      insertRole(ROLE.id);
      insertItem("i-11");
      // 当日已用 200 tokens
      const { ulid } = await import("ulidx");
      db.prepare(
        "INSERT INTO usage_log (id, caller, model, input_tokens, output_tokens, created_at) VALUES (?, 'evaluate', 'm', 180, 20, ?)",
      ).run(ulid(), NOW);
      const llm = fakeTransport([JSON.stringify({ score: 5, action_note: "x" })]);
      await expect(evaluate({ id: "i-11" }, llm)).rejects.toThrow(/预算/);
      expect(llm.calls.length).toBe(0);
      // 次日（LOCAL_TZ 窗口外）——把已用挪到两天前即恢复
      db.exec("UPDATE usage_log SET created_at='2025-12-30T00:00:00.000Z'");
      const r = await evaluate({ id: "i-11" }, llm);
      expect(r.state).toBe("scored");
    } finally {
      delete process.env.LLM_DAILY_TOKEN_BUDGET;
    }
  });
});
