---
type: epic
title: "Phase2/E5：阈值按战区差异化机制"
parent: initiative-intel-command-center
covers: ["R7"]
after: ["epic-multichannel-push"]
refined: false
risk: medium
---

# Phase2/E5：阈值按战区差异化机制

## Description

roles 加可空列 score_threshold（NULL=全局默认 4）；高优判据三处统一 `COALESCE(role.score_threshold, 4)`：notify 判据、deckState counts.highUnread、deckState 卡片构成裁决；白盒抽屉加字段（2~5 校验）。Q1 机制先行——具体数值等 golden scan 数据。

## Outcome

某战线「4 分过严或过松」时，指挥官可在白盒抽屉直接调该战线阈值，判据全链一致生效。

## Done when

- [ ] （refine 时落档）

## Boundaries

- Must not change：评估契约输出（score 1~5 全局不变）；global 默认 4（golden scan 数据未到前）。
- 迁移幂等可重放（AD-11 纪律）。

## Notes

- owner 授权自主推进（第二批）。requirements 于 refine 时落档。
