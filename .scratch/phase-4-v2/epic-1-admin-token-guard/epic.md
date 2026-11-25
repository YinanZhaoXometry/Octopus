---
type: epic-execution
phase: phase-4-v2
epic: epic-1-admin-token-guard
board: docs/initiative-intel-command-center/tickets/epic-admin-token-guard/epic-admin-token-guard.md
spec: spec.md
branch: phase/4-ops-hardening
worktree: ../octopus-phase-4
created: 2026-11-25
---

# epic-16(E10) ADMIN_TOKEN 写接口守卫 — 切片看板

| # | 票 | 阻塞于 | 交付 | 状态 |
| --- | --- | --- | --- | --- |
| 1 | middleware 守卫 + 登录面 | — | 局域网/远程写接口单管理员门；localhost 缺省零变化 | ✅ |

（Phase 4 三 epic 共用 worktree ../octopus-phase-4 / branch phase/4-ops-hardening，每 epic 一 commit ff 合并 main。）

**收口（2026-11-25）**：1/1 票 ✅，136 tests + build 干净（/login + Middleware 注册）。真暴露冒烟（token 401/header 200/cookie 流）随栈重建后跑。释疑：middleware=Edge runtime 无 node:crypto——adminGuard 改 Web Crypto subtle（sha256+定长逐字节比较同语义），vitest 在 Node 跑测不出此坑，真实栈冒烟逮住。
