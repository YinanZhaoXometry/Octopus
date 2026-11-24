---
type: epic-execution
phase: phase-2-v2
epic: epic-3-eval-calibration
board: docs/initiative-intel-command-center/tickets/epic-eval-calibration/epic-eval-calibration.md
spec: spec.md
branch: phase/2-v2/epic-3-eval-calibration
worktree: ../octopus-phase-2-epic-3
created: 2026-11-25
---

# epic-9(E3) 评估校准工具包 — 切片看板

| # | 票 | 阻塞于 | 交付 | 状态 |
| --- | --- | --- | --- | --- |
| 1 | golden.ts 标注工作流 | — | sample/label/scan 三子命令 + 纯函数测试；标注挂 owner | ✅ |

**收口注**：代码面收官后，owner 加源（E2）后跑 sample→label（~30 分钟）→scan，拿到 Q1 数据答案。

**收口（2026-11-25）**：1/1 票 ✅，108 tests。sample 冒烟过（真实库副本，边界全收语义正确）；标注/扫描留 owner。docker cp 活库=WAL 缺失部分快照的教训入 Gotchas。
