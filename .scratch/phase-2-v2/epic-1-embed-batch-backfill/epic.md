---
type: epic-execution
phase: phase-2-v2
epic: epic-1-embed-batch-backfill
board: docs/initiative-intel-command-center/tickets/epic-embed-batch-backfill/epic-embed-batch-backfill.md
spec: spec.md
branch: phase/2-v2/epic-1-embed-batch-backfill
worktree: ../octopus-phase-2-epic-1
created: 2026-11-25
---

# epic-7(E1) 批量 embed + 存量补算 — 切片看板

| # | 票 | 阻塞于 | 交付 | 状态 |
| --- | --- | --- | --- | --- |
| 1 | 端口 embedMany + 聚合按批 | — | 单请求多 input（请求 /10）、批级降级不炸 job、usage 批级记账 | ✅ |
| 2 | reembed 补算链 | 1 | 每日自产补算 null 向量自愈 + 手动端点 + 枚举⑤同步 | ✅ |

**并行性**：单会话串行 1→2（owner 授权自主推进模式）；01 先行让 02 复用批级基建。

**收口（2026-11-25）**：2/2 票 ✅，99 tests。智谱请求数 /10；每日 reembed 自愈 + 手动端点。
