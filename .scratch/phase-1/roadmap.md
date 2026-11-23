# Board — phase 1

Truth: BMAD tickets board（`../../docs/initiative-intel-command-center/tickets/tickets.toml`）。
本文件是阶段索引，不另立真值。Updated 2026-11-23 (audit).

| # | Epic | Scope | Covers | Wave | Status |
|---|------|-------|--------|------|--------|
| 1 | epic-platform-baseline | compose 双服务 + job 机制 + 架构测试五断言 + 三文件同步 | 基础设施 C5/C7 | **0（串行）** | planned |
| 2 | epic-ingest-pipeline | 抓取/清洗/去重/聚合 + 源管理（首个可摸 demo） | R5 R6 | 1 泳道 A | planned |
| 3 | epic-roles-and-evaluation | 幕僚工厂 + 评估引擎（回执/边界重采样/Backfill/金标） | R3 R4 R7 | 1 泳道 B（前半）→ 2 汇流（后半） | planned |
| 4 | epic-command-deck | 指挥台（UJ-1 成立） | R1 R2 | 1 泳道 C（骨架+fixtures）→ 2 接真数据 | planned |
| 5 | epic-notify-and-hardening | 推送/免打扰/深链/保留/端到端 | R8 | 3（SM 取数与 retention 可提前） | planned |

切片决议、并行波次与决策点见 initiative
`.memlog.md` 2026-11-23 条目；epic 壳在 `tickets/epic-*/`（refined: false）。
下一步：refine epic-1 → Wave 0 开工；Wave 1 三泳道各一会话一 worktree。

Statuses: planned → claimed `<date>` → shipped `<date>` (PR #N)
