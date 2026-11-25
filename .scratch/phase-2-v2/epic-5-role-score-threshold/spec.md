---
type: spec
phase: phase-2-v2
epic: epic-5-role-score-threshold
board: docs/initiative-intel-command-center/tickets/epic-role-score-threshold/epic-role-score-threshold.md
spec: spec.md
status: ready-for-agent
created: 2026-11-25
---

# Spec — epic-11(E5) 阈值按战区差异化机制

Status: ready-for-agent (2026-11-25)
需求源：PRD §6.2/OQ-6（Q1）、R7 判据一致性；151 条真实评分 0 高优的校准背景。owner 授权自主推进。

## Problem Statement

高优阈值全局锁死 4——某战线「4 分过严或过松」时（OQ-6 原话），指挥官无法按战线调整；判据散落三处（notify/counts/cards），无机制则只能逐处硬改。

## Solution

`roles.score_threshold` 可空列（NULL=全局 4）；高优判据三处统一 `COALESCE(role.score_threshold, 4)`；白盒抽屉字段透传。

## User Stories

1. As 指挥官, I want 在白盒抽屉给某战线设专属阈值, so that 「4 分过严」的战线 3 分也算高优（OQ-6）。
2. As 指挥官, I want 不设阈值时一切照旧（全局 4）, so that 零配置零回归。
3. As 指挥官, I want 阈值改动即时生效（角标/卡片分段/推送判据同源）, so that 三处判据永不漂移。

## Implementation Decisions

- **迁移 0007**：`ALTER TABLE roles ADD COLUMN score_threshold INTEGER`（可空、无默认值——NULL 即全局 4；数值策略改动无需迁移）。
- **判据三处**：notify（判据 3 的 role 查询已取行，顺带取 `COALESCE(score_threshold,4)` 作判据 1 的阈值）；deckState counts.highUnread SQL 与 cards 分段 SQL 各自 `COALESCE(roles.score_threshold, 4)`。
- **白盒抽屉**：新增「高优阈值」数字输入（2~5，空=全局 4）；roles API POST 透传 + 校验（越界 400）；参谋长生草稿不含此字段（owner 手动设定）。
- **零 env 变更**。

## Testing Decisions

- 缝 A：A 战区 threshold=5、B 战区 3、C 战区 NULL——同分数集各归段正确（counts/cards/notify 三断言）；saveRole 校验（2~5、null 透传、越界拒）。
- 构成裁决既有断言零回归。

## Out of Scope

- 数值策略本身（等 golden scan）；按战线多阈值批量编辑；评估 prompt 感知阈值（分数语义全局不变，只有「高优判定线」分化）。

## Further Notes

- owner 授权自主推进（第二批）；机制先行为数值无关——golden scan 出结果后只改数据不改代码。
