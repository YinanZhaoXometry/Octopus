---
type: spec
phase: phase-2-v2
epic: epic-1-embed-batch-backfill
board: docs/initiative-intel-command-center/tickets/epic-embed-batch-backfill/epic-embed-batch-backfill.md
spec: spec.md
status: ready-for-agent
created: 2026-11-25
---

# Spec — epic-7(E1) 批量 embed + 存量补算

Status: ready-for-agent (2026-11-25)
需求源：R6（FR-20 聚合的物理基础）、AD-3/AD-16（embedding 端口与供应商）、AD-14（聚合身份）、智谱 429 持续限流真实运行现场（memlog 2026-11-24/25 行）。owner 授权自主推进，技术决策全按推荐落定。

## Problem Statement

智谱 embedding-3 持续 429（owner key 配额）：聚合逐条调用在首建风暴下请求量大、配额压力大；190 条降级条目 embedding 永久 null（AD-14 只在 canonical 变化时重算，无补算路径）——多源（E2）之前归并地基是残的。

## Solution

端口改批量（一次 API 多条 input，请求数 /N）；聚合按批消费、批级降级；每日自产 `aggregate.reembed` 补算 null 向量条目（自愈闭环）+ 手动端点。

## User Stories

1. As 指挥官, I want 聚合一次请求嵌入一批条目, so that 智谱请求数 /N、429 配额压力直接缓解（R6/AD-16）。
2. As 指挥官, I want 单批嵌入失败只降级该批（1:1 无向量），so that 流水线永不再被限流打死。
3. As 指挥官, I want 每日自动补算无向量条目, so that 限流期降级的条目自愈、归并地基逐步追平。
4. As 指挥官, I want 手动触发补算端点, so that 大规模导入/配额恢复后立即追平不等次日。
5. As 指挥官, I want 补算的 token 也进台账, so that 成本护栏语义完整（AD-7）。

## Implementation Decisions

- **EmbeddingPort 形状细化**（AD-3 端口内调整，memlog 释疑行即凭）：`embedMany(texts: string[]) → { vectors: number[][]; usage: { inputTokens; outputTokens } }`，**替换** `embed(text)`（唯一调用方是聚合，端口保单方法最薄）。适配器一次请求 `input: texts`（openai-compatible 数组形状），usage 取 API 回传的批量合计；429 退避重试逻辑原样沿用（批级）。
- **聚合按批**：pending 非归档条目按常量 `EMBED_BATCH_SIZE = 10` 分块；每块一次 embedMany → 块内逐条走既有归并逻辑（vecNearest/并条/1:1 不变，AD-14 不动）；**批级失败**（重试耗尽仍 429/超时/网络）→ 整块降级 1:1 无向量 + 结构化日志，fan-out 照常。usage_log 每成功块一行（caller=aggregate，inputTokens=合计）。
- **补算 job**：新类型 `aggregate.reembed`（闭合枚举⑤同步，AD-11 正门）；stage `runReembed`：扫 `items WHERE embedding IS NULL AND archived_on_arrival = 0`（ORDER BY created_at）→ 同款 10 条分块 → embedMany → `UPDATE items SET embedding=?`；**块失败跳过该块继续**（部分进度 OK，次日/手动再来）；usage 同款记账。调度每日自产（dedupe `reembed:<LOCAL_TZ 日期>`，与 retention/backup 同款形状、同 fetcher 在场条件）。
- **手动端点**：`POST /api/re-embed`（无参）→ command 模块 `submitReembed`（jobs 只 INSERT，dedupe `reembed:<LOCAL_TZ 日期>:manual:<分钟>`——不撞每日自产键，模式同手动重评）；202/queued 语义同 backfill。
- **State truth**：无新 env（批量常量与重试参数为实现常量）。

## Testing Decisions

- 只测外部行为：适配器 = fixture server 断言**单请求含 N 条 input**、批量 429 退避后 200、耗尽抛错；聚合 = fixture embedMany 端口断言按批调用次数、批级降级、usage 每块一行、AD-14 既有断言不回归；reembed = 一次性 SQLite 断言补算成功/块失败跳过/幂等重跑、调度 dedupe、端点 202。
- 缝：缝 A（真 SQLite + fixture 端口）+ 缝 B（枚举⑤既有测试同步），零新缝。

## Out of Scope

- 相似度阈值调参（Deferred 原样）；换供应商（Deferred 原样）；deck 补算按钮（端点够用）；embedding 维度/模型变更（schema 2048 维不动）。

## Further Notes

- owner 授权自主推进（2026-11-25），grill 决策全按推荐，memlog 开题行有全记录，可随时推翻。
- 历史降级条目（190 条 null）由补算 job 首夜追平。
