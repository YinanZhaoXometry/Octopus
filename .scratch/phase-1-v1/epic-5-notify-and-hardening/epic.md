---
type: epic-execution
phase: phase-1-v1
epic: epic-5-notify-and-hardening
board: docs/initiative-intel-command-center/tickets/epic-notify-and-hardening/epic-notify-and-hardening.md
spec: spec.md
branch: phase/1-v1/epic-5-notify-and-hardening
worktree: ../octopus-phase-1-epic-5
created: 2026-11-24
---

# epic-5 推送与收尾加固 — 切片看板（Wave 3）

| # | 票 | 阻塞于 | 交付 | 状态 |
| --- | --- | --- | --- | --- |
| 1 | notifications/push 表 + push 端口 + notify 判据/免打扰 | — | 两表迁移、web-push 适配器（无 key null）、判据链（pushed/dnd/skip）、深链 payload | ✅ |
| 2 | retention.sweep + 手动重评 + SW 订阅 + 设置页 | 1 | 每日 90d 清理、待处理段重评按钮+API、sw.js+订阅端点、dnd 窗口设置页 | ✅ |
| 3 | SM 计量 + 全系统核验 + 合并 | 2 | sm-metrics 脚本、壳 Done-when 全核验、initiative Done-when 核验、冒烟 | ✅ |

**收口（2026-11-24）**：3/3 票 ✅，74 tests。Phase 1 五 epic 代码面收官；SM-1 自报项与金标实际校准挂起至指挥官（key/基线），浏览器推送需 VAPID 后人工订阅验证
