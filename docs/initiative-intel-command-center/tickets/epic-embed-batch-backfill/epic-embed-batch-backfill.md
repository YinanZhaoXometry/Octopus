---
type: epic
title: "Phase2/E1：批量 embed + 存量补算"
parent: initiative-intel-command-center
covers: ["R6"]
after: ["epic-v1-polish"]
refined: true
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

- [ ] 端口 embedMany 批量：适配器单请求多 input、429 批级退避；聚合按批（10）消费、批级降级 1:1。
- [ ] `aggregate.reembed` 每日自产（⑤同步）+ `POST /api/re-embed` 手动端点；补算块失败跳过、幂等重跑。
- [ ] usage 每成功批一行（caller=aggregate）；`just spec` 全绿。

## Boundaries

- EmbeddingPort 形状细化属端口内调整（AD-3 不变，memlog 释疑行即凭）。
- Must not change：AD-14 聚合身份稳定性；降级语义（批级 1:1，fan-out 照常）。
- 不做：换供应商（Deferred 原样）、相似度阈值调参（Deferred 原样）。

## Notes

- owner 授权自主推进（2026-11-25「不用等回复直到完成 phase2」），全决策按推荐、memlog 留痕可推翻。
- refine 走 nz 工程链（2026-11-25，自主模式）：EmbeddingPort 改 embedMany 单方法（删 embed，唯一调用方聚合）；聚合 10 条分块、批级降级；reembed 每日自产+手动端点（dedupe 分钟级独立键，模式同手动重评）；零新 env。
- spec — `../../../../.scratch/phase-2-v2/epic-1-embed-batch-backfill/spec.md`
