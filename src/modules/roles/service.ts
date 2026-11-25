import { ulid } from "ulidx";
import { createHash } from "node:crypto";
import type { Db } from "../../shared/db/connection";
import { compilePrompt, type RoleFields } from "./compile";

/** AD-9 内容哈希版本：sha256(prompt) 前 10 位。服务端专用（compile 保持纯文本，客户端可 import）。 */
export function promptVersion(prompt: string): string {
  return createHash("sha256").update(prompt).digest("hex").slice(0, 10);
}

/**
 * roles 表唯一写者（AD-5）。热键（R1）：保存时自动分配最小空闲 1~9；
 * 归档置 NULL 释放、恢复重取；DB 部分唯一索引（活跃行）兜底防并发冲突。
 */
export const HOTKEY_MIN = 1;
export const HOTKEY_MAX = 9;

export interface RoleDraft extends RoleFields {
  id?: string;
  promptOverridden?: boolean;
  compiledSystemPrompt?: string;
  quickActions?: unknown;
  scoreThreshold?: number | null; // epic-11：可空=全局 4；2~5
  now: string;
}

/** epic-11：阈值校验——null/undefined=全局 4；2~5 整数；越界抛错（路由转 400）。 */
export function validateScoreThreshold(v: number | null | undefined): number | null {
  if (v === null || v === undefined) return null;
  if (!Number.isInteger(v) || v < 2 || v > 5) throw new Error("score_threshold 越界：2~5 整数或空（空=全局 4）");
  return v;
}

function freeHotkey(db: Db): number | null {
  const taken = new Set(
    (
      db.prepare("SELECT hotkey FROM roles WHERE is_active = 1 AND hotkey IS NOT NULL").all() as Array<{
        hotkey: number;
      }>
    ).map((r) => r.hotkey),
  );
  for (let k = HOTKEY_MIN; k <= HOTKEY_MAX; k++) {
    if (!taken.has(k)) return k;
  }
  return null; // 9 个全占：无热键，仍可建（导航上限 9 战区属 epic-4 语义）
}

export function saveRole(db: Db, draft: RoleDraft): string {
  const overridden = draft.promptOverridden ?? false;
  const prompt = overridden && draft.compiledSystemPrompt ? draft.compiledSystemPrompt : compilePrompt(draft);
  const version = promptVersion(prompt);
  const quick = draft.quickActions === undefined ? null : JSON.stringify(draft.quickActions);
  const threshold = validateScoreThreshold(draft.scoreThreshold);

  if (draft.id) {
    const cur = db.prepare("SELECT hotkey FROM roles WHERE id = ?").get(draft.id) as { hotkey: number | null } | undefined;
    if (!cur) throw new Error(`幕僚不存在：${draft.id}`);
    db.prepare(
      `UPDATE roles SET name=?, goal=?, inclusion_rules=?, noise_rules=?, noise_keywords=?, report_format=?,
       quick_actions=?, compiled_system_prompt=?, prompt_overridden=?, prompt_version=?, score_threshold=?, updated_at=? WHERE id=?`,
    ).run(
      draft.name,
      draft.goal,
      draft.inclusionRules,
      draft.noiseRules,
      draft.noiseKeywords,
      draft.reportFormat,
      quick,
      prompt,
      overridden ? 1 : 0,
      version,
      threshold,
      draft.now,
      draft.id,
    );
    return draft.id;
  }

  const id = ulid();
  const hotkey = freeHotkey(db);
  db.prepare(
    `INSERT INTO roles (id, name, goal, inclusion_rules, noise_rules, noise_keywords, report_format,
     quick_actions, compiled_system_prompt, prompt_overridden, prompt_version, hotkey, score_threshold, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
  ).run(
    id,
    draft.name,
    draft.goal,
    draft.inclusionRules,
    draft.noiseRules,
    draft.noiseKeywords,
    draft.reportFormat,
    quick,
    prompt,
    overridden ? 1 : 0,
    version,
    hotkey,
    threshold,
    draft.now,
    draft.now,
  );
  return id;
}

/** FR-11 归档：is_active=false 退出导航/评估（后半装载查询消费），热键置空释放，历史保留。 */
export function archiveRole(db: Db, id: string, now: string): void {
  db.prepare("UPDATE roles SET is_active = 0, hotkey = NULL, updated_at = ? WHERE id = ?").run(now, id);
}

/** FR-11 恢复：重取最小空闲热键；历史评估数据完好。 */
export function restoreRole(db: Db, id: string, now: string): void {
  db.prepare("UPDATE roles SET is_active = 1, hotkey = ?, updated_at = ? WHERE id = ?").run(
    freeHotkey(db),
    now,
    id,
  );
}

export interface RoleRow {
  id: string;
  name: string;
  goal: string;
  hotkey: number | null;
  isActive: boolean;
  promptOverridden: boolean;
  promptVersion: string;
  compiledSystemPrompt: string;
  inclusionRules: string;
  noiseRules: string;
  noiseKeywords: string;
  reportFormat: string;
  quickActions: unknown;
  scoreThreshold: number | null;
}

export function listRoles(db: Db, opts: { activeOnly?: boolean } = {}): RoleRow[] {
  const rows = (
    opts.activeOnly
      ? db.prepare("SELECT * FROM roles WHERE is_active = 1 ORDER BY hotkey IS NULL, hotkey, created_at").all()
      : db.prepare("SELECT * FROM roles ORDER BY is_active DESC, created_at").all()
  ) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: r.id as string,
    name: r.name as string,
    goal: r.goal as string,
    hotkey: (r.hotkey as number | null) ?? null,
    isActive: r.is_active === 1,
    promptOverridden: r.prompt_overridden === 1,
    promptVersion: r.prompt_version as string,
    compiledSystemPrompt: r.compiled_system_prompt as string,
    inclusionRules: (r.inclusion_rules as string) ?? "",
    noiseRules: (r.noise_rules as string) ?? "",
    noiseKeywords: (r.noise_keywords as string) ?? "",
    reportFormat: (r.report_format as string) ?? "",
    quickActions: r.quick_actions ? JSON.parse(r.quick_actions as string) : null,
    scoreThreshold: (r.score_threshold as number | null) ?? null,
  }));
}
