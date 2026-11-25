---
type: spec
phase: phase-3-v2
epic: epic-2-quick-action-execution
board: docs/initiative-intel-command-center/tickets/epic-quick-action-execution/epic-quick-action-execution.md
spec: spec.md
status: ready-for-agent
created: 2026-11-25
---

# Spec — epic-14(E8) 自定义快捷操作执行

Status: ready-for-agent (2026-11-25)
需求源：PRD §4.2 FR-6（自定义快捷操作 v2 才执行——本 epic 闭合）、「战线→行动闭环」。owner 授权自主推进。

## Problem Statement

参谋长给每条卡片建议了快捷操作（如「生成试用清单」），但只是文字展示——指挥官看到了行动方向还得自己动手，闭环断在最后一公里。

## Solution

卡片快捷操作 chips 可点：执行 = 幕僚上下文 + 条情内容 + 操作指令的一次 LLM 生成；结果持久化（二次点击零成本复用）、内联展开、一键存为收藏备注（接 epic-12）。

## User Stories

1. As 指挥官, I want 点卡片上的「生成试用清单」直接得到结果, so that 行动从看到做只差一次点击（FR-6 v2）。
2. As 指挥官, I want 结果持久化且重复点击不重跑, so that 探索零成本（结果表即缓存）。
3. As 指挥官, I want 结果一键存为收藏备注, so that 产出直接进行动种子库（epic-12 闭环）。
4. As 指挥官, I want token 消耗进台账, so that 成本可见（AD-7）。

## Implementation Decisions

- **迁移 0010**：`quick_action_results(id, item_id, role_id, action, result, created_at)`，UK `(item_id, role_id, action)`。
- **执行面**（roles 模块 `runQuickAction`，chief 先例同步调用）：system = 幕僚身份（compiled_system_prompt 前 500 字为上下文）+「执行快捷操作：<action>，输出中文正文」；user = 标题+正文（截 4000）。usage_log caller='meta' 带 role_id；**无 LLM key → 显式报错**（route 503，同 chief）；无 receipt（结果表 UK 即缓存）。
- **AD-5 释疑行**（memlog 开题行）：`quick_action_results` 写者 = roles 模块（chief 先例——LLM 生成面），架构测试 ② OWNERSHIP 同步。
- **API**：`POST /api/quick-action`（执行/复用）、`GET ?itemId&roleId`（卡片加载时取已有结果）。
- **UI**：CardView chips（该卡所属幕僚的 quickActions）→ 点击 POST（loading 态）→ 结果内联展开 + 「存为收藏备注」→ PATCH favorites note（未收藏则先收藏再写备注）。
- **零 env 变更**（LLM 走既有 LLM_API_KEY）。

## Testing Decisions

- 缝 A 模块直测：fixture LLM——首执行落表+usage 行；二次执行零 LLM 调用（cached:true）；无 llm 显式 Error；item/role 不存在报错。
- 架构 ② OWNERSHIP 加 roles 域新表后全绿；既有断言零回归。

## Out of Scope

- 流式输出；自定义操作编辑 UI（参谋长生成为准）；跨幕僚操作。

## Further Notes

- owner 授权自主推进（第三批）；操作名含空格/标点直接进 UK 列（SQLite TEXT 比对）。
