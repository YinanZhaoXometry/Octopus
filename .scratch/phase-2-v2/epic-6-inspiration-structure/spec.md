---
type: spec
phase: phase-2-v2
epic: epic-6-inspiration-structure
board: docs/initiative-intel-command-center/tickets/epic-inspiration-structure/epic-inspiration-structure.md
spec: spec.md
status: ready-for-agent
created: 2026-11-25
---

# Spec — epic-12(E6) 灵感库结构化（note+tags）

Status: ready-for-agent (2026-11-25)
需求源：PRD §6.2（灵感库完整形态 v2：独立页与结构化整理）、「收藏即行动闭环最小种子」。owner 授权自主推进。

## Problem Statement

灵感库是纯链接堆——没有「为什么收藏」的判断记录，也没有检索维度；条目一多即失序。

## Solution

favorites 加可空 note（一句话判断）与 tags（JSON 字符串数组）；灵感库页展示 + 内联编辑 + 标签筛选。

## User Stories

1. As 指挥官, I want 给收藏写一句话备注, so that 三个月后还记得当初为什么收藏。
2. As 指挥官, I want 给收藏打标签并按标签筛选, so that 同主题行动种子可成组检索。

## Implementation Decisions

- **迁移 0008**：`ALTER TABLE favorites ADD COLUMN note TEXT` / `ADD COLUMN tags TEXT`（JSON 数组字符串，可空）。
- **写面**：command 模块 `setFavoriteMeta(db, itemId, note, tags)`（写者域不变 AD-5）；`PATCH /api/favorites`（itemId + note/tags 可选字段，tags 逗号分隔→JSON）；GET 返回 note/tags。
- **灵感库页**：每条展开备注/标签 + 内联编辑（PATCH）；顶部标签筛选 chips。
- **零 env 变更**。

## Testing Decisions

- 缝 A：setFavoriteMeta 写读回环、tags JSON 编解码、PATCH 校验（未知 itemId 404/400）、toggleFavorite 既有语义零回归。

## Out of Scope

- 独立整理页/状态机（待使用反馈=Q2 后续）；多级标签；搜索。

## Further Notes

- owner 授权自主推进（第二批）。
