import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Db } from "../src/shared/db/connection";

// 缝 A + fake LLM 端口注入（AD-3）：参谋长契约（FR-9）——Zod 拒形状漂移、失败重试一次、usage_log（AD-7）。
const NOW = "2026-01-03T00:00:00.000Z";
let dir: string;
let db: Db;

const validDraft = {
  inclusion_rules: "大厂后端 JD、AI 团队扩张",
  noise_rules: "纯广告、八卦",
  noise_keywords: ["广告", "促销"],
  report_format: "一句话结论 + 依据链接",
  quick_actions: ["看原文", "搜同类岗位"],
};

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "octopus-chief-"));
  const { openDb } = await import("../src/shared/db/connection");
  const { runMigrations } = await import("../src/shared/db/migrate");
  db = openDb(join(dir, "chief.db"));
  runMigrations(db);
});

afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("参谋长生草稿（FR-9 契约 + AD-7 计量）", async () => {
  it("合法 JSON（含代码围栏）→ 草稿字段；一次调用一行 usage_log(caller=meta)", async () => {
    const { generateChiefDraft } = await import("../src/modules/roles/chief");
    const calls: string[] = [];
    const llm = {
      model: "test-llm",
      async chat(input: { system: string; user: string }) {
        calls.push(input.user);
        return {
          text: "```json\n" + JSON.stringify(validDraft) + "\n```",
          usage: { inputTokens: 120, outputTokens: 80 },
        };
      },
    };
    const draft = await generateChiefDraft(db, llm, { name: "求职幕僚", goal: "盯招聘", now: NOW });
    expect(draft.inclusion_rules).toContain("大厂后端");
    expect(draft.noise_keywords).toContain("广告");
    expect(draft.quick_actions).toContain("搜同类岗位");
    expect(calls[0]).toContain("求职幕僚"); // 极简输入进 meta prompt
    const usage = db.prepare("SELECT caller, model, input_tokens FROM usage_log").all() as Array<any>;
    expect(usage).toHaveLength(1);
    expect(usage[0].caller).toBe("meta");
    expect(usage[0].input_tokens).toBe(120);
  });

  it("非法 JSON → 重试一次后成功；两次调用两行 usage", async () => {
    const { generateChiefDraft } = await import("../src/modules/roles/chief");
    let n = 0;
    const llm = {
      model: "test-llm",
      async chat() {
        n++;
        return {
          text: n === 1 ? "这不是 JSON" : JSON.stringify(validDraft),
          usage: { inputTokens: 10, outputTokens: 5 },
        };
      },
    };
    const draft = await generateChiefDraft(db, llm, { name: "x", goal: "y", now: NOW });
    expect(draft.report_format).toContain("一句话");
    expect(n).toBe(2);
    const usage = db.prepare("SELECT COUNT(*) AS n FROM usage_log").get() as { n: number };
    expect(usage.n).toBe(2);
  });

  it("两次都非法 → 抛错（明确失败，FR-9 重试入口由 UI 承担）", async () => {
    const { generateChiefDraft } = await import("../src/modules/roles/chief");
    const llm = {
      model: "test-llm",
      async chat() {
        return { text: "still not json", usage: { inputTokens: 1, outputTokens: 1 } };
      },
    };
    await expect(generateChiefDraft(db, llm, { name: "x", goal: "y", now: NOW })).rejects.toThrow(/参谋长/);
    const usage = db.prepare("SELECT COUNT(*) AS n FROM usage_log").get() as { n: number };
    expect(usage.n).toBe(2); // 失败的调用也记账
  });
});
