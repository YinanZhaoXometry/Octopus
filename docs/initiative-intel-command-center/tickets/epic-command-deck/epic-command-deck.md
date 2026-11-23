---
type: epic
title: "指挥台：晨间巡查成立"
parent: initiative-intel-command-center
covers: ["R1", "R2"]
after: ["epic-roles-and-evaluation"]
refined: false
risk: medium
---

# 指挥台：晨间巡查成立

## Description

指挥官的日常表面：战区 Tab + 高优角标（30s 轮询计数端点）+ 数字键切换 + IME/焦点作用域键盘规则；卡片流按构成裁决渲染（高优未读 > 已读弱化 > 低分折叠 > 失败尾段）；四操作（收藏/原文/搁置+撤销 u/降噪直通）；已读进入战区即清零；灵感库（v1 单列）、偏好、设置页（免打扰/预算/主题/**归档恢复入口**）。完成时 **UJ-1 晨间巡查可人肉端到端演练**。

## Outcome

每天 15 分钟的"战情巡查"取代全天碎片化刷资讯——SM-1/SM-2 的载体成立。

## Done when

- [ ] Tab/角标/停留记忆/热键生命周期全链路；切换渲染 <200ms。
- [ ] 键盘规则落地：IME 组合态与文本焦点内单键归输入；s/Enter/x/n/u 生效；Esc 关浮层；`?` 速查。
- [ ] 卡片流构成裁决渲染 + 已读弱化 + 搁置 toast 撤销 + 评估失败卡手动重评入口。
- [ ] 30s 轮询端点（角标+顶栏警示计数），aria-live 60s 合并播报。
- [ ] 灵感库/设置（免打扰窗口、预算表 budget-meter、明暗主题 -ink、已归档幕僚恢复）。
- [ ] UJ-1 按验收条款走通（含误扫数字键→标记未读恢复路径）。

## Boundaries

- 不做推送与深链（epic-5）；不做评估/幕僚本体（epic-3）。
- Must not change：任何时间驱动的 UI 自动变化（永久 Non-Goal）；AD-2（Web 只 INSERT jobs）；AD-15（轮询是唯一可见性通道）。
- Touch point：`command` 模块全域；消费 UX 双 spine 的组件规格（theater-tab/intel-card/drawer-panel 由 epic-3 共建）。

## References

- parent — `../../initiative-intel-command-center.md`（R1、R2）
- architecture — `../../architecture-intel-command-center/architecture-intel-command-center.md`（AD-2/5/10/15）
- prd — `../../prd-intel-command-center/prd-intel-command-center.md`（FR-1~7、§2.3 UJ-1）
- ux — `../../ux-intel-command-center/EXPERIENCE.md`（IA/构成裁决/键盘/状态/Key Flows）· DESIGN.md（全部 token 与组件）
- mockups — `../../ux-intel-command-center/mockups/`（command-deck.html、aide-drawer.html）

## Notes

- 并行提示：**UI 骨架 = Wave 1 泳道 C**（fixtures 假数据先行：Tab/角标/键盘/卡片渲染对 schema 开发）；真数据在 Wave 2 epic-3 后半完成后接通。本 epic 的 `after` 在票据层保持指向 epic-3（真数据汇流），泳道内的骨架故事不受此阻塞——refine 时区分。
- requirements 于 refine 时落档。
