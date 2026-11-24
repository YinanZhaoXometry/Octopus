---
type: spec
phase: phase-1-v1
epic: epic-3-roles-and-evaluation
board: docs/initiative-intel-command-center/tickets/epic-roles-and-evaluation/epic-roles-and-evaluation.md
scope: 前半（Wave 1 泳道 B）：roles 模块 + 参谋长 + 白盒
status: ready-for-agent
created: 2026-11-24
---

# Spec — epic-3 前半：幕僚工厂（roles 模块 + 参谋长 + 白盒）

Status: ready-for-agent (2026-11-24)
需求源：R3（FR-8~11）；术语与规则三件套定义以 PRD §3 为准。

## Problem Statement

指挥官无法创建幕僚：评估引擎（后半）没有可装载的评估主体。幕僚工厂（两字段创建 → 参谋长草稿 → 白盒确认 → 保存生效）是 FR-8~10 的链路；归档/恢复（FR-11）是生命周期底座。

## Solution

`/roles` 管理页（复用 epic-2 的 shadcn 底座）：两字段创建抽屉 → 参谋长生草稿（LLM 端口；无 key 走手动起草兜底）→ 白盒抽屉（表单 ⇄ Prompt 双视图同源）→ 保存落库即生效；归档/恢复开关。指挥台集成（导航/热键切换）留 epic-4。

## User Stories

1. As 指挥官, I want 只填名称与一句话诉求就发起幕僚创建, so that 零门槛开工（FR-8）。
2. As 指挥官, I want 参谋长 10 秒内给出可编辑的完整草稿, so that 不用从零写规范（FR-9）。
3. As 指挥官, I want 生成失败有明确提示与重试, so that 不是无声卡死（FR-9）。
4. As 指挥官, I want 没 key 时手动起草同一份白盒, so that 配 key 前也能用（grill 决议 2026-11-24）。
5. As 指挥官, I want 白盒抽屉里改表单立刻看到 Prompt 同步拼接、改 Prompt 也行, so that 双视图同源（FR-10）。
6. As 指挥官, I want 保存前一切只存在于草稿, so that 刷新即弃无后台残留（FR-10）。
7. As 指挥官, I want 保存即生效（热键自动分配、进导航数据面）, so that 幕僚立即可用（FR-10）。
8. As 指挥官, I want 归档/恢复幕僚, so that 评估（后半）装载随之增减、历史保留（FR-11）。
9. As builder, I want 编译器单点+内容哈希版本, so that 措辞任何变化可追溯（AD-9）。
10. As builder, I want 参谋长调用记 usage_log（caller=meta）, so that 成本台账完整（AD-7）。

## Implementation Decisions

- grill 决议（2026-11-24）：无 LLM_API_KEY → 两字段提交给出明确失败 + 「手动起草」入口（同一白盒，空白起草）；不违反 FR-9 的明确失败路径。
- **roles 表**（AD-5/AD-9）：id、name、goal（创建原话，留档）、`inclusion_rules`（收录标准）、`noise_rules`（降噪红线）、`noise_keywords`（粗筛词表，换行分隔）、`report_format`（汇报格式）、`quick_actions`（建议 JSON）、`compiled_system_prompt`、`prompt_overridden`、`prompt_version`（sha256 前 10 位）、`hotkey`（1~9，可空）、`is_active`、created/updated_at。
- **编译器单点**（roles 模块 compile.ts）：`compilePrompt(fields)` 纯函数确定性拼接（身份段/三件套/输出契约 score 1~5 整数 + action_note ≤40 字）；表单改动保存时重编译并更新 `prompt_version`；用户在 Prompt 视图手改 → `prompt_overridden=true`，此后表单改动不再自动覆盖（AD-9），显式「恢复编译」可反悔。
- **热键**（R1）：保存时自动分配最小空闲 1~9；归档释放、恢复重取；DB 建部分唯一索引兜底（`WHERE hotkey IS NOT NULL AND is_active = 1`）。活跃冲突在 roles 模块校验。
- **参谋长契约**（FR-9）：LLM 端口单次调用，输出 Zod 校验 `{ inclusion_rules, noise_rules, noise_keywords[], report_format, quick_actions[] }`；校验失败重试一次（FR-22 同款纪律）；每次调用插 usage_log（caller=meta，AD-7）；无 key 工厂返回 null → API 明确报错。
- **LLM 适配器**（AD-3/AD-16）：openai-compatible chat completions；env：`LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL`（默认 deepseek-chat）。
- **白盒双视图**（FR-10）：表单视图与 Prompt 视图共享同一份草稿 state；表单 onChange 实时重编译显示；Prompt 视图编辑置 overridden；保存才落库——服务端无草稿态。
- **不做的**：评估装载/打分/Backfill（后半，Wave 2）；粗筛执行（后半）；导航与热键切换 UI（epic-4，数据面本票就绪）。

## Testing Decisions

- 缝 A + fake LLM 端口注入（fixture 返回合法/非法 JSON 两版）：生成契约（Zod 拒形状漂移）、usage_log 行、重试一次后失败。
- 编译器：同字段同哈希；任一字段变化 → 哈希变化；overridden 后表单提交不覆盖 prompt。
- 热键：连建 3 个得 1/2/3；归档 #2 后新建得 2（释放重用）；恢复时 2 被占 → 得下一个空闲。
- 归档/恢复：is_active 翻转；（后半的装载查询直接消费该列）。
- 人工冒烟：`just dev` → /roles → 手动起草走通白盒 → 保存 → 列表出现 + 热键分配。

## Out of Scope

- 评估流水线、粗筛执行、Backfill、金标（epic-3 后半，Wave 2）。
- llm_receipts 回执层（后半，随 FR-22 重评落地）。
- 指挥台导航/热键切换/角标（epic-4）。

## Further Notes

- 本 epic 壳的 Done-when 含后半（评估引擎）条目——前半合并时只勾已完成项，壳在 Wave 2 收口。
- refine 走 nz 工程链；壳 refined 落地时翻 true + memlog 行。
