---
type: epic-execution
phase: phase-2-v2
epic: epic-2-cn-sources-rsshub
board: docs/initiative-intel-command-center/tickets/epic-cn-sources-rsshub/epic-cn-sources-rsshub.md
spec: spec.md
branch: phase/2-v2/epic-2-cn-sources-rsshub
worktree: ../octopus-phase-2-epic-2
created: 2026-11-25
---

# epic-8(E2) 中文生态源（RSSHub 自托管）— 切片看板

| # | 票 | 阻塞于 | 交付 | 状态 |
| --- | --- | --- | --- | --- |
| 1 | 信任名单 + RSSHub compose 服务 | — | just up-cn 一键自托管中文源；SSRF 精确逃逸口；env/State truth/Gotchas 同步 | ✅ |

**收口注**：单票垂直切片；compose 改动人工冒烟（profile 起停 + 默认 up 零回归）。

**收口（2026-11-25）**：1/1 票 ✅，103 tests。compose config 校验 profiles 过；RSSHub 镜像拉取与真实加源留 owner 首次 `just up-cn` 时人工冒烟（1GB 按需拉取不代跑）。
