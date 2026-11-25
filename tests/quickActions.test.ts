import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Db } from "../src/shared/db/connection";

// 缝 A：快捷操作执行（epic-14）——fixture LLM；结果表即缓存；chief 先例计量。
const NOW = "2026-01-03T00:00:00.000Z";
let dir: string;
let db: Db;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "octopus-qa-"));
  const { openDb } = await import("../src/shared/db/connection");
  const { runMigrations } = await import("../src/shared/db/migrate");
  db = openDb(join(dir, "qa.db"), { allowExtension: true });
  runMigrations(db);
  db.prepare(
    "INSERT INTO roles (id, name, goal, compiled_system_prompt, prompt_version, is_active, created_at, updated_at) VALUES ('r1','AI 幕僚','g','规范上下文','pv1',1,?,?)",
  ).run(NOW, NOW);
  db.prepare("INSERT INTO items (id, title, body_clean, created_at) VALUES ('i1', 'TorchTPU 发布', '正文内容', ?)").run(NOW);
});

afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

function fixtureLlm() {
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

describe("runQuickAction（epic-14：结果表即缓存 + chief 先例计量）", () => {
  it("首执行：落表 + usage（caller=meta 带 role_id）；二次执行 cached 零 LLM", async () => {
    const { runQuickAction } = await import("../src/modules/roles/quickActions");
    const llm = fixtureLlm();
    const r1 = await runQuickAction(db, { llm, roleId: "r1", itemId: "i1", action: "生成试用清单", now: NOW });
    expect(r1.cached).toBe(false);
    expect(r1.result).toContain("TorchTPU"); // fixture 截 10 字
    expect(llm.calls()).toBe(1);
    const usage = db.prepare("SELECT caller, role_id FROM usage_log").all() as Array<{ caller: string; role_id: string }>;
    expect(usage[0]).toMatchObject({ caller: "meta", role_id: "r1" });

    const r2 = await runQuickAction(db, { llm, roleId: "r1", itemId: "i1", action: "生成试用清单", now: NOW });
    expect(r2).toEqual({ action: "生成试用清单", result: r1.result, cached: true });
    expect(llm.calls()).toBe(1); // 结果表即缓存
  });

  it("不同 action 各自成键；无 llm / 缺幕僚 / 缺条情显式报错", async () => {
    const { runQuickAction } = await import("../src/modules/roles/quickActions");
    const llm = fixtureLlm();
    await runQuickAction(db, { llm, roleId: "r1", itemId: "i1", action: "生成试用清单", now: NOW });
    const r2 = await runQuickAction(db, { llm, roleId: "r1", itemId: "i1", action: "评估接入成本", now: NOW });
    expect(r2.cached).toBe(false); // 不同 action 不共缓存
    expect(llm.calls()).toBe(2);

    const nullLlm = null as never;
    await expect(
      runQuickAction(db, { llm: nullLlm, roleId: "r1", itemId: "i1", action: "x", now: NOW }),
    ).rejects.toThrow();
    await expect(
      runQuickAction(db, { llm: fixtureLlm(), roleId: "ghost", itemId: "i1", action: "x", now: NOW }),
    ).rejects.toThrow("幕僚不存在");
    await expect(
      runQuickAction(db, { llm: fixtureLlm(), roleId: "r1", itemId: "ghost", action: "x", now: NOW }),
    ).rejects.toThrow("情报不存在");
  });

  it("LLM 抛错 → 不落表不记账（无可计量消耗；记账在 chat 成功后——chief 同语义）", async () => {
    const { runQuickAction } = await import("../src/modules/roles/quickActions");
    const failing = { model: "test-llm", async chat() { throw new Error("boom"); } };
    await expect(
      runQuickAction(db, { llm: failing as never, roleId: "r1", itemId: "i1", action: "x", now: NOW }),
    ).rejects.toThrow("boom");
    const usage = db.prepare("SELECT caller FROM usage_log").all() as Array<{ caller: string }>;
    expect(usage).toHaveLength(0); // chat 抛错无可计量消耗（记账在 chat 成功后）
    const n = db.prepare("SELECT COUNT(*) AS n FROM quick_action_results").get() as { n: number };
    expect(n.n).toBe(0);
  });
});
