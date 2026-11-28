import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Db } from "../src/shared/db/connection";

// 缝 A + MeteredLlmPort 注入（AD-3 / AD-7）：参谋长零 Db 依赖，经计量接缝落账并受日预算门控。
const NOW = "2026-01-03T00:00:00.000Z";
let dir: string;
let db: Db;
let dbPath: string;

const validDraft = {
  inclusion_rules: "大厂后端 JD、AI 团队扩张",
  noise_rules: "纯广告、八卦",
  noise_keywords: ["广告", "促销"],
  report_format: "一句话结论 + 依据链接",
  quick_actions: ["看原文", "搜同类岗位"],
};

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "octopus-chief-"));
  dbPath = join(dir, "chief.db");
  const { openDb } = await import("../src/shared/db/connection");
  const { runMigrations } = await import("../src/shared/db/migrate");
  db = openDb(dbPath);
  runMigrations(db);
});

afterEach(() => {
  delete process.env.LLM_DAILY_TOKEN_BUDGET;
  delete process.env.LLM_API_KEY;
  delete process.env.DATABASE_PATH;
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("参谋长生草稿（FR-9 契约 + AD-7 计量门控）", () => {
  it("合法 JSON（含代码围栏）→ 草稿字段；generateChiefDraft 零 Db 参数，经 MeteredLlmPort 记 caller=meta", async () => {
    const { generateChiefDraft } = await import("../src/modules/roles/chief");
    const { createMeteredLlm } = await import("../src/shared/ports/metering");
    const calls: string[] = [];
    const transport = {
      model: "test-llm",
      async chat(input: { system: string; user: string }) {
        calls.push(input.user);
        return {
          text: "```json\n" + JSON.stringify(validDraft) + "\n```",
          usage: { inputTokens: 120, outputTokens: 80 },
        };
      },
    };
    const draft = await generateChiefDraft(createMeteredLlm(db, transport), {
      name: "求职幕僚",
      goal: "盯招聘",
      now: NOW,
    });
    expect(draft.inclusion_rules).toContain("大厂后端");
    expect(draft.noise_keywords).toContain("广告");
    expect(draft.quick_actions).toContain("搜同类岗位");
    expect(calls[0]).toContain("求职幕僚");
    const usage = db.prepare("SELECT caller, role_id, model, input_tokens FROM usage_log").all() as Array<any>;
    expect(usage).toEqual([{ caller: "meta", role_id: null, model: "test-llm", input_tokens: 120 }]);
  });

  it("非法 JSON → 重试一次后成功；两次调用两行 usage", async () => {
    const { generateChiefDraft } = await import("../src/modules/roles/chief");
    const { createMeteredLlm } = await import("../src/shared/ports/metering");
    let n = 0;
    const transport = {
      model: "test-llm",
      async chat() {
        n++;
        return {
          text: n === 1 ? "这不是 JSON" : JSON.stringify(validDraft),
          usage: { inputTokens: 10, outputTokens: 5 },
        };
      },
    };
    const draft = await generateChiefDraft(createMeteredLlm(db, transport), { name: "x", goal: "y", now: NOW });
    expect(draft.report_format).toContain("一句话");
    expect(n).toBe(2);
    const usage = db.prepare("SELECT COUNT(*) AS n FROM usage_log").get() as { n: number };
    expect(usage.n).toBe(2);
  });

  it("两次都非法 → 抛错且两次解析失败调用均记账", async () => {
    const { generateChiefDraft } = await import("../src/modules/roles/chief");
    const { createMeteredLlm } = await import("../src/shared/ports/metering");
    const transport = {
      model: "test-llm",
      async chat() {
        return { text: "still not json", usage: { inputTokens: 1, outputTokens: 1 } };
      },
    };
    await expect(
      generateChiefDraft(createMeteredLlm(db, transport), { name: "x", goal: "y", now: NOW }),
    ).rejects.toThrow(/参谋长/);
    const usage = db.prepare("SELECT COUNT(*) AS n FROM usage_log").get() as { n: number };
    expect(usage.n).toBe(2);
  });

  it("日预算触顶时 PUT /api/roles 返回 429 + code=budget-paused（不发起外部请求）", async () => {
    const { ulid } = await import("ulidx");
    process.env.DATABASE_PATH = dbPath;
    process.env.LLM_API_KEY = "dummy-key-never-sent";
    process.env.LLM_DAILY_TOKEN_BUDGET = "50";
    db.prepare(
      "INSERT INTO usage_log (id, caller, model, input_tokens, output_tokens, created_at) VALUES (?, 'evaluate', 'm', 60, 0, ?)",
    ).run(ulid(), new Date().toISOString());

    const { PUT } = await import("../src/app/api/roles/route");
    const res = await PUT(
      new Request("http://localhost/api/roles", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "独立开发", goal: "寻产品信号" }),
      }),
    );
    expect(res.status).toBe(429);
    const body = (await res.json()) as { error: string; code: string };
    expect(body.code).toBe("budget-paused");
  });
});
