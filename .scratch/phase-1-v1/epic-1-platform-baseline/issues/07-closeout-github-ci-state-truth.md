# 07: 收尾 — GitHub 私有仓 + CI 生效 + State truth

**What to build:** epic 关门动作：建 GitHub 私有仓库、push main、CI 首跑真绿（不再是空转文件）、AGENTS.md 登记 State truth 与远端、壳 Done-when 五条逐项核验勾选、Wave 1 交接注记写好。此票完成 = Wave 0 结束，三条泳道可以开闸。

**Blocked by:** 06

**Status:** done 2026-11-24

- [x] `gh` 建私有仓 `octopus`；main 与 workflow push
- [x] GitHub Actions 首跑绿（与 `just spec` 同序列：tsc --noEmit + vitest）
- [x] AGENTS.md：State truth 登记 `DATABASE_PATH`（名、owner 文件、语义）；远端地址登记
- [x] 壳 Done-when 五条逐项核验并勾选（board 票据）
- [x] 本 epic 切片表全 ✅；initiative memlog 收尾行
- [x] Wave 1 交接注记：泳道 worktree 分支直接自 main 拉 `phase/1-v1/epic-<M>-<slug>`（epic-1 已并入 main，Phase 分支按合并即删纪律不复存）；泳道合并各自直接回 main；不改共享 schema/ports，需要即停下开 decision
