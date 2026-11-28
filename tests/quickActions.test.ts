import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Db } from "../src/shared/db/connection";

// 缝 A：快捷操作执行（epic-14 + AD-7 计量门控）——MeteredLlmPort 注入；结果表缓存优先于日预算门控。
const NOW = "2026-01-03T00:00:00.000Z";
let dir: string;
let db: Db;
let dbPath: string;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "octopus-qa-"));
  dbPath = join(dir, "qa.db");
  const { openDb } = await import("../src/shared/db/connection");
  const { runMigrations } = await import("../src/shared/db/migrate");
  db = openDb(dbPath, { allowExtension: true });
  runMigrations(db);
  db.prepare(
    "INSERT INTO roles (id, name, goal, compiled_system_prompt, prompt_version, is_active, created_at, updated_at) VALUES ('r1','AI 幕僚','g','规范上下文','pv1',1,?,?)",
  ).run(NOW, NOW);
  db.prepare("INSERT INTO items (id, title, body_clean, created_at) VALUES ('i1', 'TorchTPU 发布', '正文内容', ?)").run(NOW);
});

afterEach(() => {
  delete process.env.LLM_DAILY_TOKEN_BUDGET;
  delete process.env.LLM_API_KEY;
  delete process.env.DATABASE_PATH;
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

function fixtureTransport() {
  let calls = 0;
  return {
    model: "test-llm",
    calls() {
      return calls;
    },
    async chat(input: { system: string; user: string }) {
      calls++;
      return {
        text: `执行结果：${input.user.slice(0, 10)}`,
        usage: { inputTokens: 10, outputTokens: 5 },
      };
    },
  };
}

describe("runQuickAction（epic-14：结果表即缓存 + MeteredLlmPort 预算门控）", () => {
  it("首执行落表记账（caller=meta 带 role_id）；预算耗尽后已缓存结果照常返回，新动作返回 429 budget-paused", async () => {
    const { runQuickAction } = await import("../src/modules/roles/quickActions");
    const { createMeteredLlm } = await import("../src/shared/ports/metering");
    process.env.LLM_DAILY_TOKEN_BUDGET = "15";

    const transport = fixtureTransport();
    const llm = createMeteredLlm(db, transport);

    // 1) 首执行消耗 15 tokens 恰达预算上限
    const r1 = await runQuickAction(db, { llm, roleId: "r1", itemId: "i1", action: "生成试用清单", now: NOW });
    expect(r1.cached).toBe(false);
    expect(r1.result).toContain("TorchTPU");
    expect(transport.calls()).toBe(1);
    const usage = db.prepare("SELECT caller, role_id FROM usage_log").all() as Array<{ caller: string; role_id: string }>;
    expect(usage[0]).toMatchObject({ caller: "meta", role_id: "r1" });

    // 2) 预算已暂停，但命中 quick_action_results 缓存仍零成本直接返回
    const r2 = await runQuickAction(db, { llm, roleId: "r1", itemId: "i1", action: "生成试用清单", now: NOW });
    expect(r2).toEqual({ action: "生成试用清单", result: r1.result, cached: true });
    expect(transport.calls()).toBe(1);

    // 3) POST /api/quick-action 触发未缓存动作：捕获 BudgetPaused 返回 429 + code=budget-paused
    const { ulid } = await import("ulidx");
    process.env.DATABASE_PATH = dbPath;
    process.env.LLM_API_KEY = "dummy-key-never-sent";
    db.prepare(
      "INSERT INTO usage_log (id, caller, model, input_tokens, output_tokens, created_at) VALUES (?, 'meta', 'm', 20, 0, ?)",
    ).run(ulid(), new Date().toISOString());

    const { POST } = await import("../src/app/api/quick-action/route");
    const res = await POST(
      new Request("http://localhost/api/quick-action", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ itemId: "i1", roleId: "r1", action: "全新未缓存操作" }),
      }),
    );
    expect(res.status).toBe(429);
    const body = (await res.json()) as { error: string; code: string };
    expect(body.code).toBe("budget-paused");
  });

  it("不同 action 各自成键；无 llm / 缺幕僚 / 缺情报显式报错", async () => {
    const { runQuickAction } = await import("../src/modules/roles/quickActions");
    const { createMeteredLlm } = await import("../src/shared/ports/metering");
    const transport = fixtureTransport();
    const llm = createMeteredLlm(db, transport);

    await runQuickAction(db, { llm, roleId: "r1", itemId: "i1", action: "生成试用清单", now: NOW });
    const r2 = await runQuickAction(db, { llm, roleId: "r1", itemId: "i1", action: "评估接入成本", now: NOW });
    expect(r2.cached).toBe(false);
    expect(transport.calls()).toBe(2);

    const nullLlm = null as never;
    await expect(
      runQuickAction(db, { llm: nullLlm, roleId: "r1", itemId: "i1", action: "x", now: NOW }),
    ).rejects.toThrow();
    await expect(
      runQuickAction(db, { llm: createMeteredLlm(db, fixtureTransport()), roleId: "ghost", itemId: "i1", action: "x", now: NOW }),
    ).rejects.toThrow("幕僚不存在");
    await expect(
      runQuickAction(db, { llm: createMeteredLlm(db, fixtureTransport()), roleId: "r1", itemId: "ghost", action: "x", now: NOW }),
    ).rejects.toThrow("情报不存在");
  });

  it("传输抛错 → 不落表不记账", async () => {
    const { runQuickAction } = await import("../src/modules/roles/quickActions");
    const { createMeteredLlm } = await import("../src/shared/ports/metering");
    const failing = createMeteredLlm(db, { model: "test-llm", async chat() { throw new Error("boom"); } });
    await expect(
      runQuickAction(db, { llm: failing, roleId: "r1", itemId: "i1", action: "x", now: NOW }),
    ).rejects.toThrow("boom");
    const usage = db.prepare("SELECT caller FROM usage_log").all() as Array<{ caller: string }>;
    expect(usage).toHaveLength(0);
    const n = db.prepare("SELECT COUNT(*) AS n FROM quick_action_results").get() as { n: number };
    expect(n.n).toBe(0);
  });
});
