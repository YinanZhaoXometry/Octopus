---
type: epic-execution
phase: phase-1-v1
epic: epic-1-platform-baseline
board: docs/initiative-intel-command-center/tickets/epic-platform-baseline/epic-platform-baseline.md
spec: spec.md
branch: phase/1-v1
worktree: ../octopus-phase-1
created: 2026-11-24
---

# epic-1 平台基线 — 切片看板

真值分工：epic 是什么/构建顺序/依赖 = BMAD 看板（board 字段）；怎么做 = `spec.md`；切片与状态 = 本文件 + `issues/`。

**Wave 0 串行**：一条链 01→07，无并行泳道。实现只在 Phase worktree（`../octopus-phase-1`，分支 `phase/1-v1`），规划与状态修订在 main 检出。

规则：

- 每张票落 commit 时 `just spec` 必须绿；动了门（justfile 目标）就**同 commit** 同步 CI workflow 与 AGENTS.md Commands（三文件同步）。
- 认领 = 改 issue 的 `Status:` 行 + 本表状态，随该票 commit 落分支（Wave 0 单人串行，epic 合并时回 main）。
- 架构测试不攒尾：断言④随 02、⑤随 03、①③最小形态随 01 落，每票让门紧一点。
- 全绿后：07 勾完 → 壳 Done-when 核对 → GitHub 私有仓 + push → CI 生效 → **Wave 1 开闸**（epic-2 摄取 / epic-3 前半 roles / epic-4 前半 UI 骨架，三泳道各一会话一 worktree）。

## 切片表

| # | 票 | 阻塞于 | 交付 | 状态 |
| --- | --- | --- | --- | --- |
| 01 | tracer-bullet：工具链 + Next 骨架 + 门最小闭环 | — | setup/dev/spec 三命令 + CI 镜像 + 骨架 + ports 类型面 | ✅ |
| 02 | SQLite 基座 + 迁移机制 + jobs 表 | 01 | PRAGMA 单处、可重放迁移、DATABASE_PATH 闭环断言④ | ✅ |
| 03 | job 机制：AD-11 全套 | 02 | 原子领取/租约/dedupe/闭合枚举+⑤、platform.heartbeat | ✅ |
| 04 | worker 宿主：cron 心跳循环 | 03 | worker 入口每分钟 tick、领取完成心跳 job、结构化日志 | ✅ |
| 05 | app 心跳端点 + 空壳页真健康 | 04 | 三方健康端点（活性从 jobs 推导，不加表） | ✅ |
| 06 | compose 双服务 + 冒烟 | 05 | `just up` 一条命令全起、人工冒烟清单过 | ✅ |
| 07 | 收尾：GitHub 私有仓 + CI 生效 + State truth | 06 | push、Actions 首跑绿、AGENTS 登记、壳 Done-when 全勾 | ✅ |

**epic-1 收口（2026-11-24）**：全部 7 票 ✅。GitHub 私有仓 `YinanZhaoXometry/octopus` 已建，main 已 push，CI 首跑 **success**（run 45352024493）。壳 Done-when 五条核验勾选；State truth 登记 `DATABASE_PATH`；memlog 收尾行在案。Phase 分支 `phase/1-v1` 与 worktree `../octopus-phase-1` 按合并即删纪律移除。**Wave 1 开闸**：epic-2 摄取 / epic-3 前半 roles / epic-4 前半 UI 骨架，三泳道各一会话一 worktree，分支直接自 main 拉 `phase/1-v1/epic-<M>-<slug>`，合并各自直接回 main；泳道不改共享 schema/ports，需要即停下开 decision。
