---
type: spec
phase: phase-1-v1
epic: epic-3-roles-and-evaluation
scope: 后半（Wave 2）：评估引擎
board: docs/initiative-intel-command-center/tickets/epic-roles-and-evaluation/epic-roles-and-evaluation.md
status: ready-for-agent
created: 2026-11-24
---

# Spec — epic-3 后半：评估引擎

Status: ready-for-agent (2026-11-24)
需求源：R7（FR-21~24）、R4（FR-12~14）；回执/重采样按 AIHOT 蒸馏 §3.3/§3.4 的 octopus 改形（AD-7/FR-22 已定）；行为规格 spine 定死，本 spec 只补实现定夺。

## Problem Statement

幕僚已能建，但没有引擎让它们对情报打分：角标、卡片批注、推送全部无米。评估引擎是系统的心脏——粗筛省费、契约保形、回执省钱、预算兜底。

## Solution

fetch 聚合产出后按活跃幕僚 fan-out `evaluate.item`；组装器（AD-4 单点）粗筛先行、数据位截断 4000 字；LLM 输出 Zod 强校验、边界重采样（FR-22）；回执层同键免费重跑（AD-7）；日预算触顶暂停次日恢复（FR-23）；Backfill 24h 按幕僚原子（FR-12~14）。评估落 `evaluations`（origin/prompt_version 可追溯）。

## User Stories

1. As 指挥官, I want 新幕僚保存后自动参与评估、归档即退出, so that 装载零改码（FR-21）。
2. As 指挥官, I want 每张卡片带 score+action_note, so that 5 秒可判（R2 数据面）。
3. As 指挥官, I want 粗筛词表命中的情报不花 LLM 钱, so that 成本受控（FR-23）。
4. As 指挥官, I want 日预算触顶时评估暂停、次日自动恢复、状态可见, so that 账单可控（FR-23）。
5. As 指挥官, I want Backfill 按钮回溯 24h 且幂等, so that 新建完不空荡、改规则可验证（FR-12/13）。
6. As 指挥官, I want 同输入重评免费（回执命中）, so that 重跑不重复付费（AD-7）。
7. As builder, I want 评估行记录 origin+prompt_version, so that 结果可追溯、推送只认 realtime（AD-4/AD-13）。
8. As builder, I want 边界重采样, so that ≥4 判定噪声平方级衰减（FR-22）。
9. As builder, I want 金标门槛扫描工具, so that 收尾校准可执行（epic 壳收尾）。

## Implementation Decisions

- **evaluations 表**（pipeline 唯一写者，AD-4/AD-5）：(item_id, role_id) 复合 UK upsert；`state ∈ {scored, filtered, failed}`——粗筛命中记显式 `filtered`（FR-23 或然项取显式）；score 可空（filtered/failed）；origin（realtime|backfill）；prompt_version。
- **组装器**（pipeline 单点，AD-4）：system = compiled_system_prompt（指令位）；user = 标题+正文截断 4000 字（数据位，模板固定）；输出 Zod `{score: 1~5 int, action_note: ≤40 字}`，失败重试一次 → 仍败记 `failed`。
- **粗筛**（组装器内、LLM 前）：noise_keywords（换行分隔）任一命中标题/正文 → state=filtered，零 LLM 调用。
- **重采样**（FR-22）：首采 score ∈ {3,4} → 第二次独立采样（attemptTag='rs'，回执键不同）→ 存 `round((s1+s2)/2)`（∈{3,4}）；高优判定随存储值。
- **回执层**（AD-7 简化形）：logic_key = `caller:role_id:prompt_version:sha256(system+user)`；先写 pending 占位再调用；完成写响应+usage 标 completed；HTTP 明确失败 → failed（可重试）；超时/崩溃遗留 pending → 超 30 分钟视同 unknown，**不自动重发**（手动重评才重发并覆盖，最坏多付一次）；completed 命中直接复用答案，零成本。
- **预算护栏**（FR-23）：`LLM_DAILY_TOKEN_BUDGET`（默认 1,000,000）vs usage_log 当日（`LOCAL_TZ` 折算，默认 Asia/Shanghai）SUM(input+output)；触顶 → 评估 stage 把 job 退回 pending + 结构化日志「预算暂停次日续跑」（scan 便宜）；次日 00:00 后自然恢复；counts 端点带 `budgetPaused` 供指挥台显示（epic-4 后半渲染）。
- **realtime fan-out**：聚合 stage 返回新建/并入的 item ids → 对每个**活跃**幕僚 enqueue `evaluate.item`（payload {item_id, role_id}，dedupe `eval:<item>:<role>`）。
- **Backfill**（FR-12~14）：白盒按钮 → command INSERT `evaluate.backfill`（AD-2 只投递 ✓）；dedupe `backfill:<role_id>:<LOCAL_TZ 日期>` 幂等；范围=发现时间 ∈ now-24h 的全部情报（不论已有评估）；分块 LLM（回执复用）→ **单短事务批量 upsert**（AD-12）；origin=backfill（AD-13：不推送不写 sent 行——推送属 epic-5）。
- **金标工具**：`scripts/golden-scan.ts` 读 `golden/<role>.json`（[{text, expectHigh}]）跑评估器打印门槛指标；**执行需真实 key 与数据——工具本波交付，校准由指挥官在有 key 后跑**（epic 壳收尾项挂起原因，memlog 记行）。
- **不做的**：推送/sent 行（epic-5）；手动重评 API（epic-5）；流式/并行度控制（单机单用户，逐条顺序评估够用）。

## Testing Decisions

- 缝 A + fake LLM 端口注入：契约校验（含超长截断）、粗筛零调用、重采样路径、回执命中零成本、pending→unknown 不自动重发、预算触顶退回 pending、backfill 幂等与原子 upsert、origin 标记。
- fake LLM 记录调用次数与输入——粗筛/回执/预算的「零调用」断言靠它。

## Out of Scope

- 推送/sent 行、手动重评 API、免打扰（epic-5）。
- deck 接真数据（epic-4 后半，本波同批）。
- 金标实际校准执行（需 key）。

## Further Notes

- env 净增：`LLM_DAILY_TOKEN_BUDGET`、`LOCAL_TZ`（模板同 commit 扩）。
- 壳 Done-when 的金标条目：工具交付即勾「工具就位」，实际校准挂起至 key 就位（memlog 记）。
