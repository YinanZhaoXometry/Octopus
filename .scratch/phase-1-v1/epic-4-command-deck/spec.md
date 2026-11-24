---
type: spec
phase: phase-1-v1
epic: epic-4-command-deck
board: docs/initiative-intel-command-center/tickets/epic-command-deck/epic-command-deck.md
scope: 前半（Wave 1 泳道 C）：指挥台骨架 + fixtures
status: ready-for-agent
created: 2026-11-24
---

# Spec — epic-4 前半：指挥台骨架（fixtures）

Status: ready-for-agent (2026-11-24)
需求源：R1（FR-1~4）、R2（FR-5~7）；行为规格以 UX spine（EXPERIENCE.md + DESIGN.md，status final）为准——本 spec 只补实现定夺，不复述 spine。

## Problem Statement

系统还没有指挥台：指挥官没有「晨间战情巡查」的表面。评估引擎（后半）没有产出，但 UI 骨架可以先立——用 fixtures 驱动把 R1/R2 的全部交互行为做真，后半只换数据源。

## Solution

`/` 变成指挥台：顶栏战区 Tab 行（真实活跃幕僚）+ 卡片流（fixtures 驱动）+ 键盘模型（IME 守卫先于一切键位）+ 30s 轮询骨架（AD-15）+ 构成裁决渲染。

## User Stories

1. As 指挥官, I want 数字键 `1`~`9` 切战区、点击 Tab 同效, so that 键盘是一等公民（FR-1）。
2. As 指挥官, I want 中文输入法打字时单键不误触, so that IME 态按键归输入法（UX spine 焦点作用域规则）。
3. As 指挥官, I want 重开系统停留上次战区（localStorage）, so that 视角自己选（FR-1）。
4. As 指挥官, I want Tab 角标=高优未读数、进入即清零, so that 数字直给（FR-3）。
5. As 指挥官, I want 卡片流按 高优未读→高优已读弱化→低分折叠→失败尾段 排布 + 摘要行, so that 5 秒可判（UX spine 构成裁决）。
6. As 指挥官, I want 卡片四操作 `s`/`Enter`/`x`/`n` 键盘可达 + hover 显露, so that 不依赖鼠标（FR-2/R2）。
7. As 指挥官, I want 搁置弹「已搁置。撤销？」且 5 秒内 `u` 恢复, so that 误触零损失（FR-2）。
8. As 指挥官, I want `n` 直通降噪红线编辑区（≤2 交互）, so that 纠偏快（FR-7）。
9. As 指挥官, I want 零幕僚首启给唯一主操作「新建第一个幕僚」, so that 首用不迷路（UX spine 状态）。
10. As 指挥官, I want `?` 速查、`Esc` 关浮层, so that 键位可发现（UX spine）。
11. As builder, I want /api/counts 轮询端点（真形状）+ 30s 循环, so that AD-15 通道后半只填数据。

## Implementation Decisions

- **fixtures = 代码模块**（`src/modules/command/fixtures.ts`）：两战区各 ~8 条覆盖四区段；卡片流纯客户端渲染；**Wave 2 换真数据时只替换数据源**（epic-4 后半「接真数据」）。
- **角标/已读/搁置状态 = 客户端 state**（fixture 级）；read_state/favorites 落库属后半（接真数据时换 API）。
- **/api/counts**（command 模块，AD-15）：返回真形状 `{ theaters: {<role_id>: {highUnread: n}}, sourceUnhealthy: n, generatedAt }`——前半数值来自 DB 可得的 sourceUnhealthy（epic-2 unhealthyCount）+ highUnread 全 0（评估未存在）；30s 客户端轮询已接好，后半填真值。摘要行时间戳即轮询面。
- **降噪直通（前半形态）**：`n` → `/roles?edit=<id>&focus=noise`（编辑器打开并聚焦降噪红线 textarea；≤2 交互达标）。原地白盒抽屉与 Backfill 按钮属后半统一。
- **改热键 UI / 设置页 / 灵感库**：让给后半/epic-5（EXPERIENCE IA 表；本票 Tab `⚙` 菜单仅「标记全部未读/归档」两项占位）。
- **键盘模型**：全局 keydown 守卫 = `!event.isComposing && 焦点不在 input/textarea/contenteditable`；`Esc` 例外恒生效；`↑↓` 焦点移动、`?` 速查。深链 `?theater=&item=` 定位高亮 2 秒。
- **DESIGN.md 视觉**：priority/theater-active 语义色、score 徽章数字即信息、max-w-4xl、暗色默认（已随 shadcn init）。
- **不做的**：评估真数据/角标真值（后半）、read_state 落库（后半）、Backfill（后半）、设置/灵感库/改热键（后半/epic-5）、aria-live 节流只做基础版。

## Testing Decisions

- 缝 A 不适用（纯客户端 UI）；验证 = 构成裁决与键盘守卫抽成纯函数测试（ordering: given cards+read/snooze state → 段位序列；guard: given event → 是否放行），加 dev 人工冒烟清单（键盘路径手测）。
- /api/counts 形状快照测试（缝 A：真 DB + unhealthyCount）。

## Out of Scope

- 评估真数据、read_state/favorites 落库、Backfill（后半 Wave 2）。
- 设置页、灵感库、改热键 UI、推送深链真实到达（后半/epic-5；深链解析骨架本票做）。
- 移动端（<768 可读不可诺）。

## Further Notes

- 壳 Done-when 含「接真数据」条目——后半（Wave 2）收口时勾。
- refine 走 nz 工程链（本票无 owner 分支问题——UX spine 已定死行为；实现裁量见上，memlog 记行）。
