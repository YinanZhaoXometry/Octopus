# 01: 端口 embedMany + 聚合按批消费

**What to build:** EmbeddingPort 形状细化（`embedMany(texts)` 替换 `embed`）；适配器单请求多 input（usage 取批量合计，429 批级退避沿用）；聚合把 pending 非归档条目按 10 条分块调取——智谱请求数 /10，批失败整块降级 1:1 不炸 job。

**Blocked by:** None

**Status:** done 2026-11-25

- [x] 适配器 embedMany：fixture server 断言**单请求、请求体含 N 条 input**、返回 N 条向量与合计 usage
- [x] 适配器批量 429：退避后 200（沿用既有重试语义）；耗尽仍 429 → 抛错（聚合接批级降级）
- [x] 聚合分块：11 条 pending → 两次 embedMany 调用（10+1）；归并语义不回归（AD-14 既有断言照过）
- [x] 批级降级：embedMany 抛错 → 该批全 1:1 无向量、零 usage 记账、fan-out 照常、聚合完成不抛
- [x] usage_log：每成功批一行（caller=aggregate、inputTokens=合计）
- [x] `just spec` 全绿
