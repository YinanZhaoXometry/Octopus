---
type: epic
title: "Phase2/E6：灵感库结构化（note+tags）"
parent: initiative-intel-command-center
covers: ["R2"]
after: ["epic-role-score-threshold"]
refined: true
risk: low
---

# Phase2/E6：灵感库结构化（note+tags）

## Description

favorites 加可空列 note（一句话为什么收藏）与 tags（JSON 字符串数组）；灵感库页内联编辑 + 标签筛选——「收藏即行动闭环最小种子」的 v2 结构化形态（PRD §6.2）。迁移幂等可重放。

## Outcome

收藏不再只是链接堆——带判断与标签的行动种子库，可按标签检索。

## Done when

- [x] 迁移 0008：favorites.note / favorites.tags 可空列（幂等重放）。
- [x] command 写面：setFavoriteMeta（note/tags 写者合规 AD-5）；GET 返回 note/tags。
- [x] 灵感库页：note/tags 展示 + 内联编辑 + 标签筛选；`just spec` 全绿。

## Boundaries

- Must not change：收藏/取消收藏语义与判据（R2）；command 写者域（AD-5）。
- 不做：独立整理页/状态机（待使用反馈再立项——Q2 后续）。

## Notes

- owner 授权自主推进（第二批）。
- refine 走 nz 工程链（2026-11-25，自主模式）：tags=JSON 字符串数组列（简单标签，不建关系表）；note 单行文本；编辑走 PATCH 端点。
- spec — `../../../../.scratch/phase-2-v2/epic-6-inspiration-structure/spec.md`
