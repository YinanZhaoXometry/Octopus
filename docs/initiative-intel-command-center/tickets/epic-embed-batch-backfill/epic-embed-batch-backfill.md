---
type: epic
title: "Phase2/E1：批量 embed + 存量补算"
parent: initiative-intel-command-center
covers: ["R6"]
after: ["epic-v1-polish"]
refined: false
risk: low
---

# Phase2/E1：批量 embed + 存量补算

## Description

智谱 embedding-3 持续 429（owner key 配额）下的直接债务与多源前置：

1. **批量 embed**——EmbeddingPort 形状细化：`embed(text)` → `embedMany(texts)`（一次 API 多条 input，请求数 /N）；聚合按批（常量 10）调取，批级失败按既有降级语义 1:1。
2. **存量补算**——新 job `aggregate.reembed` 每日自产（dedupe `reembed:<LOCAL_TZ 日期>`）：扫 `embedding IS NULL` 的非归档 items 批量重嵌；手动端点同路径。429 期降级条目自愈闭环。
3. `jobs.type` 闭合枚举（AD-18⑤）同步。

## Outcome

归并在配额受限下也能逐步追平；智谱请求量 /N；降级条目随每日补算自愈，多源（E2）就绪。

## Done when

- [ ] （refine 时落档）

## Boundaries

- EmbeddingPort 形状细化属端口内调整（AD-3 不变，memlog 释疑行即凭）。
- Must not change：AD-14 聚合身份稳定性；降级语义（批级 1:1，fan-out 照常）。
- 不做：换供应商（Deferred 原样）、相似度阈值调参（Deferred 原样）。

## Notes

- owner 授权自主推进（2026-11-25「不用等回复直到完成 phase2」），全决策按推荐、memlog 留痕可推翻。
- requirements 于 refine 时落档。
