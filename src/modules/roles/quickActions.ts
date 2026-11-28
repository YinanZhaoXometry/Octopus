import { ulid } from "ulidx";
import type { Db } from "../../shared/db/connection";
import type { MeteredLlmPort } from "../../shared/ports";

/**
 * 自定义快捷操作执行（epic-14，FR-6 v2 闭合）：幕僚上下文 + 情报内容 + 操作指令
 * → 一次 LLM 生成，结果落 quick_action_results（UK item+role+action）——**结果表自身即缓存**，
 * 重复执行零 LLM 成本（且优先于日预算门控）。计量与预算（AD-3 / AD-7）由 `MeteredLlmPort` 承担。
 * 写者域释疑（memlog 2026-11-25 开题行）：本表写者 = roles 模块。
 * 无 LLM → 显式报错（route 转 503，FR-9 同款）。
 */

const SYSTEM_TEMPLATE = `你是「<NAME>」幕僚。你的规范上下文：
<CONTEXT>
</CONTEXT>
现在就给出的这条情报，执行快捷操作：「<ACTION>」。直接输出中文正文结果（不要 JSON、不要寒暄）。`;

export interface QuickActionResult {
  action: string;
  result: string;
  cached: boolean;
}

export async function runQuickAction(
  db: Db,
  deps: {
    llm: MeteredLlmPort;
    roleId: string;
    itemId: string;
    action: string;
    now: string;
  },
): Promise<QuickActionResult> {
  const existing = db
    .prepare("SELECT result FROM quick_action_results WHERE item_id = ? AND role_id = ? AND action = ?")
    .get(deps.itemId, deps.roleId, deps.action) as { result: string } | undefined;
  if (existing) return { action: deps.action, result: existing.result, cached: true };

  if (!deps.llm) throw new Error("快捷操作缺 LLM 端口依赖");

  const role = db
    .prepare("SELECT name, compiled_system_prompt FROM roles WHERE id = ? AND is_active = 1")
    .get(deps.roleId) as { name: string; compiled_system_prompt: string } | undefined;
  if (!role) throw new Error(`幕僚不存在或已归档：${deps.roleId}`);
  const item = db
    .prepare("SELECT title, body_clean FROM items WHERE id = ?")
    .get(deps.itemId) as { title: string; body_clean: string | null } | undefined;
  if (!item) throw new Error(`情报不存在：${deps.itemId}`);

  const system = SYSTEM_TEMPLATE.replace("<NAME>", role.name)
    .replace("<CONTEXT>", role.compiled_system_prompt.slice(0, 1200))
    .replace("<ACTION>", deps.action);
  const user = `${item.title}\n\n${(item.body_clean ?? "").slice(0, 4000)}`;

  const r = await deps.llm.complete({
    caller: "meta",
    roleId: deps.roleId,
    system,
    user,
    now: deps.now,
  });

  db.prepare(
    `INSERT INTO quick_action_results (id, item_id, role_id, action, result, created_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(item_id, role_id, action) DO NOTHING`,
  ).run(ulid(), deps.itemId, deps.roleId, deps.action, r.text, deps.now);
  const row = db
    .prepare("SELECT result FROM quick_action_results WHERE item_id = ? AND role_id = ? AND action = ?")
    .get(deps.itemId, deps.roleId, deps.action) as { result: string };
  return { action: deps.action, result: row.result, cached: false };
}

/** 卡片加载面：该 (item, role) 的全部已有结果（零 LLM）。 */
export function listQuickActionResults(
  db: Db,
  roleId: string,
  itemId: string,
): Array<{ action: string; result: string }> {
  return db
    .prepare("SELECT action, result FROM quick_action_results WHERE role_id = ? AND item_id = ? ORDER BY created_at")
    .all(roleId, itemId) as Array<{ action: string; result: string }>;
}
