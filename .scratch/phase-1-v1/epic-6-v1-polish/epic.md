---
type: epic-execution
phase: phase-1-v1
epic: epic-6-v1-polish
board: docs/initiative-intel-command-center/tickets/epic-v1-polish/epic-v1-polish.md
spec: spec.md
branch: phase/1-v1/epic-6-v1-polish
worktree: ../octopus-phase-1-epic-6
created: 2026-11-24
---

# epic-6 v1 微调 — 切片看板

| # | 票 | 阻塞于 | 交付 | 状态 |
| --- | --- | --- | --- | --- |
| 1 | AD-18② 表域写者断言 | — | matcher 纯函数 + AD-5 归属表硬编码 + fixture 负例红/存量正例绿，五断言全齿 | ✅ |
| 2 | 短正文全文抓取 | — | <500 字阈值触发 FetcherPort 抓原文、readability 提取截 20k 覆盖 body_text、降级不计健康度、真网冒烟 | ✅ |
| 3 | 每日备份 + just backup | — | platform.backup 每日自产（db.backup API）7 份轮换、just backup、AGENTS.md Gotchas+Commands 同步 | ✅ |

**收口（2026-11-24）**：3/3 票 ✅，89 tests。单会话串行 01→02→03（owner Wave 2/3 偏好），01 先行使 02/03 全程被新写者断言看守。epic-2 两度 Deferred（readability）与 spine Deferred（备份策略）双双闭合。
