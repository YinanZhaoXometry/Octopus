---
type: epic-execution
phase: phase-4-v2
epic: epic-2-disk-watch
board: docs/initiative-intel-command-center/tickets/epic-disk-watch/epic-disk-watch.md
spec: spec.md
branch: phase/4-ops-hardening
worktree: ../octopus-phase-4
created: 2026-11-25
---

# epic-17(E11) 磁盘水位守望 + 容器自启 — 切片看板

| # | 票 | 阻塞于 | 交付 | 状态 |
| --- | --- | --- | --- | --- |
| 1 | counts diskLow + 顶栏警示 + compose 自启 | — | 磁盘逼近满顶栏可见；宿主重启栈自起 | ✅ |

**收口（2026-11-25）**：1/1 票 ✅，138 tests + build 干净。真栈冒烟：counts 响应含 diskLow（55G 空余=false）；restart 策略声明式生效留 owner 重启验证。
