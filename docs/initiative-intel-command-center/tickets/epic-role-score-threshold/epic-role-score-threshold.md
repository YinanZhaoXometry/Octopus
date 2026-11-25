---
type: epic
title: "Phase2/E5：阈值按战区差异化机制"
parent: initiative-intel-command-center
covers: ["R7"]
after: ["epic-multichannel-push"]
refined: true
risk: medium
---

# Phase2/E5：阈值按战区差异化机制

## Description

roles 加可空列 score_threshold（NULL=全局默认 4）；高优判据三处统一 `COALESCE(role.score_threshold, 4)`：notify 判据、deckState counts.highUnread、deckState 卡片构成裁决；白盒抽屉加字段（2~5 校验）。Q1 机制先行——具体数值等 golden scan 数据。

## Outcome

某战线「4 分过严或过松」时，指挥官可在白盒抽屉直接调该战线阈值，判据全链一致生效。

## Done when

- [ ] 迁移 0007：roles.score_threshold 可空列（幂等重放）。
- [ ] 判据三处统一 COALESCE(threshold,4)：notify / counts.highUnread / cards 构成裁决——阈值差异化断言（A 战区 5、B 战区 3 时各自归段正确）。
- [ ] 白盒抽屉字段（2~5 校验、空=全局 4）；roles API 读写透传；`just spec` 全绿。

## Boundaries

- Must not change：评估契约输出（score 1~5 全局不变）；global 默认 4（golden scan 数据未到前）。
- 迁移幂等可重放（AD-11 纪律）。

## Notes

- owner 授权自主推进（第二批）。
- refine 走 nz 工程链（2026-11-25，自主模式）：列可空 NULL=全局 4（不写死默认值，golden scan 后的全局策略调整不迁移）；白盒抽屉 UI 加一行数字输入。
- spec — `../../../../.scratch/phase-2-v2/epic-5-role-score-threshold/spec.md`
