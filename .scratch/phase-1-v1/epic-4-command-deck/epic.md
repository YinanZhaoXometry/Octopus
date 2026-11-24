---
type: epic-execution
phase: phase-1-v1
epic: epic-4-command-deck
board: docs/initiative-intel-command-center/tickets/epic-command-deck/epic-command-deck.md
spec: spec.md
branch: phase/1-v1/epic-4-command-deck
worktree: ../octopus-phase-1-epic-4
scope: 前半（Wave 1 泳道 C）
created: 2026-11-24
---

# epic-4 前半 指挥台骨架 — 切片看板

规则同前。串行链；接真数据属 Wave 2 后半。

## 切片表

| # | 票 | 阻塞于 | 交付 | 状态 |
| --- | --- | --- | --- | --- |
| 1 | deck 骨架 | — | fixtures 模块、顶栏 Tabs（真幕僚）、键盘 1~9+IME 守卫+↑↓+`?`速查+Esc、角标/清零/停留记忆、冷加载骨架、零幕僚空态、/api/counts+30s 轮询、摘要行 | ✅ |
| 2 | 卡片流 + 四操作 + 合并 | 1 | 构成裁决四区段+摘要行、intel-card（score 徽章/chips/时间）、s/Enter/x/n 键盘+hovers 显露、搁置 toast `u` 撤销、加载更多分页、深链定位高亮、降噪直通深链、顶栏不健康警示、冒烟 | ✅ |

**前半收口（2026-11-24）**：2/2 票 ✅。构成裁决/键盘守卫纯函数有测试（52 tests 全绿），端点冒烟过（counts 真形状、两页 200、热键分配 1/2）。键盘路径（1~9/s/Enter/x/n/u/↑↓/?/Esc）建议浏览器人工过一遍；接真数据属 Wave 2 后半（fixtures 删除即切换）。

## 后半切片（Wave 2 接真数据，spec 增补 2026-11-24）

| # | 票 | 阻塞于 | 交付 | 状态 |
| --- | --- | --- | --- | --- |
| 3 | deckState 落库 + counts 真值 + /api/cards | — | read_state/favorites/preferences 表（command 写，AD-5）、markRead/snooze/undo/favorite、counts（highUnread 真值+budgetPaused+sourceUnhealthy）、/api/cards（scored/failed/待评估，filtered 不出） | ✅ |
| 4 | deck 换真数据 + 合并 | 3 | fixtures 删除、四操作走 API、预算 chip（budget-warn）、待处理段=failed/待评估；无 key 冒烟（全落待处理段属预期） | ✅ |

**后半收口（2026-11-24）**：2/2 票 ✅，67 tests。全链无 key 冒烟：worker 真抓 30 raw → 27 真卡片（AD-17 拦 3 旧档）→ 全落待处理段（评估无 key 显式失败=预期）→ counts 真形状（highUnread/budgetPaused/sourceUnhealthy）→ 搁置/收藏落库回环 → 灵感库页。fixtures 已删除。壳 Done-when 见勾选
