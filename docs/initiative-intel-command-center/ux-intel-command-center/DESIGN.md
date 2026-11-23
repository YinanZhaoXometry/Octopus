---
name: Intel Command Center
description: 个人情报指挥中心的视觉身份——战情室式克制的暗色优先双主题；shadcn/ui 之上的 brand 层 delta。
status: final
colors:
  # shadcn 默认 token 全量继承（background/foreground/muted/muted-foreground/border/input/ring/card/popover/destructive，
  # 明暗两态由 shadcn 主题切换承载）。以下仅为 brand 层新增/覆盖：
  priority: '#4CC38A'          # 高优信号（暗色态）
  priority-ink: '#0E7A4A'      # 高优信号（亮色态，白底 AA）
  score-low: '#8496A8'         # score 1~3 中性徽章（暗色态）
  score-low-ink: '#5B6B7A'     # score 1~3（亮色态）
  theater-active: '#5AA9E6'    # 当前战区 Tab 下划线（暗色态）
  theater-active-ink: '#1E5FA8' # 当前战区（亮色态）
  health-bad: '#E06C75'        # 源不健康（暗色态）
  health-bad-ink: '#B3261E'    # 源不健康（亮色态，白底 5.9:1）
  budget-warn: '#E5B567'       # 预算接近/触顶（暗色态）
  budget-warn-ink: '#8A5A00'   # 预算警示（亮色态，白底 5.2:1）
typography:
  # 正文/标签继承 shadcn（Geist Sans + CJK 回退栈）；唯一 brand 覆盖：
  mono-numeric:
    fontFamily: 'Geist Mono, ui-monospace, SFMono-Regular, Menlo, monospace'
    fontWeight: '500'
    lineHeight: '1.2'
    letterSpacing: '0'
  display:
    fontFamily: 'Geist Sans, "PingFang SC", "Microsoft YaHei", system-ui, sans-serif'
    fontSize: 22px
    fontWeight: '600'
    letterSpacing: '0.01em'
rounded:
  sm: 4px     # 输入、徽章
  md: 6px     # 按钮、卡片
  lg: 10px    # 抽屉、对话框
  full: 9999px # 仅状态徽章
spacing:
  # shadcn / Tailwind 4 基数刻度全量继承，无覆盖。
components:
  theater-tab:
    underline-active: '{colors.theater-active}'
    badge-count-font: '{typography.mono-numeric}'
    badge-count-active: '{colors.priority}'
  intel-card:
    radius: '{rounded.md}'
    score-badge-high: '{colors.priority}'
    score-badge-low: '{colors.score-low}'
    score-badge-font: '{typography.mono-numeric}'
  drawer-panel:
    radius: '{rounded.lg}'
  hotkey-hint:
    radius: '{rounded.sm}'
    font: '{typography.mono-numeric}'
  source-health-dot:
    color-bad: '{colors.health-bad}'
    color-bad-light: '{colors.health-bad-ink}'
  budget-meter:
    color-warn: '{colors.budget-warn}'
    color-warn-light: '{colors.budget-warn-ink}'
    font: '{typography.mono-numeric}'
---

## Brand & Style

个人情报指挥中心是一个人的战情室。品牌姿态是**克制的 HUD**：界面本身退后，信号站出来——高优情报、角标计数、分数徽章是屏幕上少数允许"发光"的东西，其余一切保持中性安静。它不是消费内容流产品，没有无限滚动、没有推荐位、没有庆祝动效；它假设指挥官带着目的而来，15 分钟内离开。

继承 shadcn/ui 全部默认（明暗两态由主题切换承载，**默认暗色**）。本 DESIGN.md 只写 brand 层 delta：一个高优信号色、一个战区指示色、等宽数字、以及六个指挥台特有组件。不为覆盖而覆盖——shadcn 的默认即是契约。

## Colors

两色纪律 + 语义色，其余全继承：

- **高优信号 `priority`（暗 `#4CC38A` / 亮 `#0E7A4A`）**——品牌核心色。只用于表达"score ≥ 4 的高优"语义：战区角标计数（激活态）、score 4~5 徽章、Backfill 结果摘要的"新增高优 N 条"。绝不用于普通按钮、链接、hover、预算指示或装饰。
- **亮色配对规则**：凡语义色都带 `-ink` 后缀的亮色变体（`priority-ink`、`theater-active-ink`、`score-low-ink`、`health-bad-ink`、`budget-warn-ink`），组件 token 在亮色态解析为 `-ink` 值——亮色是一等公民，不是事后补。全部配对 ≥4.5:1（AA）验算过。
- **战区指示 `theater-active`（暗 `#5AA9E6` / 亮 `#1E5FA8`）**——只用于当前战区 Tab 的下划线与焦点环，表达"你在哪里"。
- **score 低分 `score-low`**——score 1~3 的中性徽章底色：存在但不喊叫。
- **健康/预算语义色 `health-bad` / `budget-warn`**——只出现在源健康点与预算表上，不做他用。

避免：渐变面、彩色点缀、第三种品牌色、把 priority 用作通用主色（shadcn 的 `primary` 保持继承不动）。

## Typography

正文、标签、说明全部继承 shadcn 的 Geist Sans 栈，并强制 CJK 回退（`PingFang SC` / `Microsoft YaHei`）——界面文案为中文，任何不覆盖 CJK 的字体决定都无效。

唯一 brand 层角色 **`mono-numeric`**：所有数字——角标计数、score 徽章、来源数、预算 token 数——用 Geist Mono 等宽字体。数字是 HUD，不是散文；对齐的数位让扫读成立。**实现注记（不占 frontmatter 键集）**：所有 `mono-numeric` 应用点必须同时启用 `font-feature-settings: "tnum" 1`——该键不在 design.md spec 的 typography 键子集内，故在此声明为组件级实现要求（hotkey-hint / intel-card 徽章 / budget-meter / 角标计数的实现都带 tnum）。`display`（22px/600）只用于空态标题与抽屉标题，出现频率刻意压低。

## Layout & Spacing

shadcn/Tailwind 4 基数刻度（4 的倍数）全量继承，无覆盖。指挥台内容区 `max-w-4xl`（896px）居中——卡片流是单列扫读面，不是宽表格产品。顶栏（战区 Tab 行）通栏。最低支持 1280px（PRD C6）；768~1279px 优雅降级（卡片变窄、快捷键提示隐藏），不做移动优化。

## Elevation & Depth

继承 shadcn——hover/active 的微投影，不把 elevation 当层级手段。白盒抽屉用遮罩 + 一层投影，卡片不用投影分层（用边框）。暗色态下额外克制：发光效果只允许出现在 `priority` 色的角标文字上，且是颜色本身而非 glow 滤镜。

## Shapes

比 shadcn 默认略紧：输入/徽章 4px、按钮/卡片 6px、抽屉/对话框 10px。紧半径读作"工具"而非"消费 App"。全圆（9999px）只出现在状态徽章（源健康点、幕僚活跃态）。

## Components

**继承 shadcn 不动**：`Button`、`Card`、`Sheet`（白盒抽屉载体）、`Dialog`、`Tabs`、`Badge`、`Sonner`(toast)、`Skeleton`、`DropdownMenu`。分页"加载更多"= 默认 `Button`；源健康行容器 = 默认 `Card` 行样式；灵感库列表 = 默认列表样式——三者无 brand 层覆盖。

Brand 层组件：

- **`theater-tab`**（战区 Tab）——顶栏一级导航。热键数字提示（`hotkey-hint`）+ 角标计数（`mono-numeric`，有高优时着 `priority` 色，为 0 时 `muted-foreground`）。激活态 = 底部 2px `theater-active` 下划线，无背景填充。
- **`intel-card`**（情报卡片）——核心单元。左缘 3px 色条按 score 高低着色（高 `priority` /低 `score-low`）；`score` 徽章（等宽数字）；`action_note` 为卡片正文；来源 chips 展示 N 个来源；底部四个操作（收藏 / 原文 / 搁置 / 降噪）hover 显露、键盘恒可达。
- **`drawer-panel`**（白盒抽屉）——右侧 `Sheet`，10px 圆角，宽 560px（<768px 时满宽）。表单视图 / Prompt 视图分段切换器置顶；未保存态顶栏常显"草稿"徽章。Prompt 视图的编辑器占满抽屉内容宽、等宽字体、软换行（不横向滚动）。
- **`hotkey-hint`**（快捷键提示）——4px 圆角等宽小方块，`⌘`/数字/字母。仅 ≥1280px 显示。
- **`source-health-dot`**——源管理页与顶栏警示的状态点，`health-bad` 呼吸闪烁（2s 周期，唯一允许的动效之一）。
- **`budget-meter`**（预算表）——设置页与顶栏摘要：今日 token 消耗/上限，等宽数字 + 细进度条，`budget-warn` 在 ≥80% 时介入。

## Do's and Don'ts

| Do | Don't |
| --- | --- |
| `priority` 只表达"高优"语义 | 把 `priority` 当通用主色用在按钮/链接/hover |
| 数字一律 `mono-numeric`（角标/score/计数/预算） | 用正文字体渲染任何数字 |
| shadcn 默认即契约，未列出的不动 | 覆盖 shadcn 的 background/muted/destructive 等 token |
| 动效只允许：hover 显露、抽屉滑入、健康点呼吸 | 庆祝动画、卡片入场连播、红点抖动 |
| 暗色为默认态，亮色为完整一等公民 | 只调暗色态、亮色态事后补 |
| 语义色一律成对（暗值 + `-ink` 亮值） | 只给暗值让亮色态对比度裸奔 |
| 单列 `max-w-4xl` 卡片流 | 多列瀑布、宽表格布局 |
