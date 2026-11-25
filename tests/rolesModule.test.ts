import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Db } from "../src/shared/db/connection";

// 缝 A：roles 模块是 roles 表唯一写者（AD-5/AD-9）。编译器纯函数单点、热键自动分配。
const NOW = "2026-01-03T00:00:00.000Z";
let dir: string;
let db: Db;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "octopus-roles-"));
  const { openDb } = await import("../src/shared/db/connection");
  const { runMigrations } = await import("../src/shared/db/migrate");
  db = openDb(join(dir, "roles.db"));
  runMigrations(db);
});

afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

const baseDraft = {
  name: "求职幕僚",
  goal: "盯住后端与 AI 基础设施的招聘信号",
  inclusionRules: "大厂后端 JD、AI 团队扩张新闻",
  noiseRules: "纯广告、与工程无关的八卦",
  noiseKeywords: "广告\n促销",
  reportFormat: "一句话结论 + 依据链接",
};

describe("编译器（AD-9 单点 + 内容哈希版本）", async () => {
  const { compilePrompt } = await import("../src/modules/roles/compile");
    const { promptVersion } = await import("../src/modules/roles/service");

  it("同字段同 Prompt 同版本；任一字段变化 → 哈希变化", () => {
    const p1 = compilePrompt(baseDraft);
    const p2 = compilePrompt({ ...baseDraft });
    expect(p1).toBe(p2);
    expect(promptVersion(p1)).toBe(promptVersion(p2));
    const p3 = compilePrompt({ ...baseDraft, inclusionRules: "加了远程岗" });
    expect(p3).not.toBe(p1);
    expect(promptVersion(p3)).not.toBe(promptVersion(p1));
  });

  it("Prompt 含三件套与输出契约（score 整数 + action_note ≤40 字）", () => {
    const p = compilePrompt(baseDraft);
    expect(p).toContain("收录标准");
    expect(p).toContain("降噪红线");
    expect(p).toContain("汇报格式");
    expect(p).toContain("score");
    expect(p).toContain("40");
  });
});

describe("幕僚生命周期（FR-8/10/11 + R1 热键）", async () => {
  it("保存即生效：编译落库、prompt_version 哈希、热键自动 1/2/3", async () => {
    const { saveRole, listRoles } = await import("../src/modules/roles/service");
    const a = saveRole(db, { ...baseDraft, now: NOW });
    const b = saveRole(db, { ...baseDraft, name: "毕业幕僚", now: NOW });
    const c = saveRole(db, { ...baseDraft, name: "育儿幕僚", now: NOW });
    const hotkeys = [a, b, c].map((id) =>
      (db.prepare("SELECT hotkey FROM roles WHERE id=?").get(id) as { hotkey: number }).hotkey,
    );
    expect(hotkeys).toEqual([1, 2, 3]);
    const row = db.prepare("SELECT compiled_system_prompt, prompt_version, is_active FROM roles WHERE id=?").get(a) as any;
    expect(row.compiled_system_prompt).toContain("收录标准");
    expect(row.prompt_version).toHaveLength(10);
    expect(row.is_active).toBe(1);
    expect(listRoles(db)).toHaveLength(3);
  });

  it("归档释放热键（置空）；新建补位；恢复时被占则取下一空闲", async () => {
    const { saveRole, archiveRole, restoreRole } = await import("../src/modules/roles/service");
    const a = saveRole(db, { ...baseDraft, now: NOW });
    const b = saveRole(db, { ...baseDraft, name: "B", now: NOW });
    const c = saveRole(db, { ...baseDraft, name: "C", now: NOW });
    archiveRole(db, b, NOW); // 释放 2
    const hk = db.prepare("SELECT hotkey, is_active FROM roles WHERE id=?").get(b) as any;
    expect(hk.hotkey).toBeNull();
    expect(hk.is_active).toBe(0);
    const d = saveRole(db, { ...baseDraft, name: "D", now: NOW }); // 补位 2
    expect((db.prepare("SELECT hotkey FROM roles WHERE id=?").get(d) as any).hotkey).toBe(2);
    restoreRole(db, b, NOW); // 2 被 D 占 → 取 4
    expect((db.prepare("SELECT hotkey FROM roles WHERE id=?").get(b) as any).hotkey).toBe(4);
    expect([a, b, c, d].map((id) => (db.prepare("SELECT is_active FROM roles WHERE id=?").get(id) as any).is_active)).toEqual([1, 1, 1, 1]);
  });

  it("overridden 幕僚：表单再保存不覆盖手改 Prompt，但版本随内容更新", async () => {
    const { saveRole } = await import("../src/modules/roles/service");
    const id = saveRole(db, {
      ...baseDraft,
      promptOverridden: true,
      compiledSystemPrompt: "手改的系统提示词",
      now: NOW,
    });
    saveRole(db, {
      id,
      ...baseDraft,
      inclusionRules: "表单改动不覆盖",
      promptOverridden: true,
      compiledSystemPrompt: "手改的系统提示词",
      now: NOW,
    });
    const row = db.prepare("SELECT compiled_system_prompt, prompt_overridden, prompt_version FROM roles WHERE id=?").get(id) as any;
    expect(row.compiled_system_prompt).toBe("手改的系统提示词");
    expect(row.prompt_overridden).toBe(1);
    expect(row.prompt_version).toHaveLength(10);
  });
});

describe("score_threshold 校验与透传（epic-11）", () => {
  it("saveRole：2~5 透传、null 存 NULL、越界抛错", async () => {
    const { saveRole, listRoles } = await import("../src/modules/roles/service");
    const base = { name: "A", goal: "g", inclusionRules: "", noiseRules: "", noiseKeywords: "", reportFormat: "", now: NOW } as const;
    saveRole(db, { ...base, scoreThreshold: 3 });
    saveRole(db, { ...base, name: "B", scoreThreshold: null });
    expect(listRoles(db).find((r) => r.name === "A")?.scoreThreshold).toBe(3);
    expect(listRoles(db).find((r) => r.name === "B")?.scoreThreshold).toBeNull();
    for (const bad of [1, 6, 2.5]) {
      expect(() => saveRole(db, { ...base, name: `X${bad}`, scoreThreshold: bad })).toThrow(/2~5/);
    }
  });
});
