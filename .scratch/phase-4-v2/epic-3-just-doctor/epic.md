---
type: epic-execution
phase: phase-4-v2
epic: epic-3-just-doctor
board: docs/initiative-intel-command-center/tickets/epic-just-doctor/epic-just-doctor.md
spec: spec.md
branch: phase/4-ops-hardening
worktree: ../octopus-phase-4
created: 2026-11-25
---

# epic-18(E12) just doctor 宿主体检 — 切片看板

| # | 票 | 阻塞于 | 交付 | 状态 |
| --- | --- | --- | --- | --- |
| 1 | doctor recipe + 三文件同步 | — | 栈健康一键体检；Gotchas 产品化 | ✅ |

**收口（2026-11-25）**：1/1 票 ✅。真栈实跑全项冒烟（daemon ✓/:3000 ✓/盘 3GB ⚠/quick_check ok 303 items/备份今日 ✓/null_vec ⚠ 303/golden · 提醒）。释疑：此版 just 强制 recipe 统一缩进，嵌套 bash 写不了——doctor 落 scripts/doctor.sh + 一行 recipe（backup-now.ts 先例）；worktree 跑无 .env 报 ⚠ 属预期（owner 在 main checkout 跑）。
