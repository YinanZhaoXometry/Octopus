# Spine Pair Review — 个人情报指挥中心 (Intel Command Center)

- **DESIGN.md:** `ux-intel-command-center/DESIGN.md`
- **EXPERIENCE.md:** `ux-intel-command-center/EXPERIENCE.md`
- **票据:** `initiative-intel-command-center.md`（R1~R8 / C1~C10）
- **Run at:** 2026-11-23

## Overall verdict

**Adequate —— 形态优秀、承重决定有三处漏提交。** 两 spine 紧贴 shadcn 示例形态：DESIGN 八章节序锁定、EXPERIENCE 必备节齐全、旅程名与 PRD §2.3 逐字一致、全部 `{path.to.token}` 引用可解析、术语零漂移。但 Pass 1 揪出三个下游必踩的洞：R8 推送的载荷文案与点击跳转行为全文未提交；指挥台卡片流的构成（全部已评估情报 vs 仅高优）在 PRD 与 mock 冲突处未裁决；亮色态一等公民的承诺下 `budget-warn` 无亮色变体（白底 1.9:1 直接破 AA）。修完 3 高 + 10 中即可达 strong。

## 1. Flow coverage — adequate

提取票据 R1~R8 全部需求名，逐一核对 EXPERIENCE.md Key Flows（要求：主角、编号步骤、climax、失败路径）。UJ-1~3 与 PRD §2.3 旅程名逐字对应，三条 flow 本身质量高（主角、步骤、climax、失败路径俱全）。

覆盖矩阵：R1 → Flow 1 ✓；R2 → Flow 1 + Flow 3 ✓；R3 → Flow 2 ✓（但归档/恢复子句缺，见下）；R4 → Flow 2 + Flow 3 ✓；R5 → 仅 Flow 1 失败路径带过；R6 → Flow 1 步骤 3 顺带（来源 chips，行为规则在 Component Patterns 补齐，可接受）；R7、R8 → 无 flow。

### Findings
- **high** R8 推送无 Key Flow，且推送的两个行为细节全文未提交：payload 组成（标题=幕僚名、正文=`action_note`）与"点击跳对应战区"的跨表面跳转。EXPERIENCE 只说"推送为系统级不占屏（免打扰配置在设置）"，载荷微文案与 click-through 落点无处可源提取 (EXPERIENCE.md IA / Key Flows)。*Fix:* 增 Flow 4「UJ-1 延伸：高优推送触达与免打扰」；至少在 Component Patterns 或 State Patterns 补 push payload 文案规则（Voice and Tone 管辖）与点击落点（跳对应战区并清零？只跳不清零？）。
- **high** R2 的卡片流构成未裁决：PRD §4.2 称"战区内的高优情报流"，mock `command-deck.html` 显示混合 score 流（"5 条高优未读 · 共 23 条"且含 score 3 卡片），`搁置 = 移出高优流` 的措辞又暗示流中存在非高优项。spine 对"卡片流里是什么"保持沉默——这是核心表面的查询定义，story-dev 无从提取 (EXPERIENCE.md IA / intel-card 行)。*Fix:* 在 IA 或 intel-card 行一句裁决（建议：全部已评估情报按时间倒序，高优计入角标；mock 解释成立）。
- **medium** R7 无 Key Flow：预算触顶/次日恢复、手动重评（FR-22）散在 State Patterns，无验收叙事；且 FR-13 的"Backfill 受预算护栏暂停并在进度区显示、次日续跑"这一 Backfill 专属状态未进 State Patterns (EXPERIENCE.md Key Flows / State Patterns)。*Fix:* 增一条预算触顶巡查 flow，或在 State Patterns 的 Backfill 行补"预算暂停显示"子句。
- **medium** R5 无专属 flow：源的增删改/暂停恢复旅程缺位，仅 Flow 1 失败路径与"源健康行"行为行带过 (EXPERIENCE.md Key Flows)。*Fix:* 补一条短 flow（添加源 → 健康 → 暂停）或在源健康行补 CRUD 行为规则。
- **medium** R3 的"归档可恢复"无落点：⚙ 菜单有"归档"，Voice 有归档 toast，但已归档幕僚从哪里找到并恢复（哪个表面列归档幕僚）无 IA 着陆；FR-12 的"按钮仅在活跃状态可用"（归档幕僚的 Backfill 按钮禁用态）也未声明 (EXPERIENCE.md IA / Component Patterns)。*Fix:* 指定归档幕僚列表位置（建议：设置或抽屉入口），补恢复交互与禁用态。

## 2. Token completeness — adequate

提取 DESIGN.md frontmatter 全部 token 与全部 `{path.to.token}` 引用：YAML `components` 下 12 个引用全部解析；EXPERIENCE 正文引用的 `priority` / `priority-ink` / `theater-active` / `budget-warn` / `display` / `mono-numeric` 按名全部可解析。全部色值为合法 6 位 hex。暗色态配对完整（priority/priority-ink、theater-active/theater-active-ink、score-low/score-low-ink），暗色组合实算全部过 AA（priority 对暗底 9.0:1、priority-foreground 对 priority 8.6:1、theater-active 对暗底 7.6:1 量级）。亮色态：priority-ink 5.4:1、theater-active-ink 6.5:1、score-low-ink 5.5:1 均过。缺口在语义色的亮色变体与 spec 键集。

### Findings
- **high** `budget-warn` 无亮色变体：`#E5B567` 对白底 1.9:1，文本与非文本（1.4.11 要求 3:1）双双不过；而 Do's and Don'ts 承诺"亮色为完整一等公民"，budget-meter 在设置页与顶栏摘要亮色态直接破 AA (DESIGN.md colors / components.budget-meter)。*Fix:* 增 `budget-warn-ink`（深琥珀，白底 ≥4.5:1，如 `#8A5A00` 量级）并接入 budget-meter 亮色态。
- **medium** `health-bad` 无亮色变体：`#E06C75` 对白底 3.2:1——非文本（健康点）贴线通过，但 mock 中 warn-pill 以其作文字色，亮色态文本用途会破 4.5:1；DESIGN 未约束其亮色用途为非文本 (DESIGN.md colors)。*Fix:* 增 `health-bad-ink` 或明文约束亮色态仅用于非文本元素。
- **medium** `typography.mono-numeric` 使用 `fontFeatureSettings` 键——超出 design.md spec 允许的键子集（fontFamily / fontSize / fontWeight / lineHeight / letterSpacing），按 spec 实现的下游 resolver 会静默丢弃 tnum；而等宽数字是 HUD 扫读的承重决定 (DESIGN.md frontmatter)。*Fix:* 把 tnum 要求移入组件 token（hotkey-hint / intel-card / budget-meter 的 font 组合）或 Typography 正文以 note 声明，确保不依赖非法键存活。
- **low** `priority-foreground`（`#08130D`）已定义但无任何组件或正文引用——悬空 token；若未来出现 priority 实心填充场景，亮色态也无前景配对声明 (DESIGN.md colors / components)。*Fix:* 删除或接入（badge-count-active 的对比声明处）。
- **low** 承重组合的对比度声明只覆盖 priority-ink 一条且数值不准：EXPERIENCE 声明 4.6:1，实算 ≈5.4:1（两个方向都过 AA，无实质风险）；theater-active-ink、score-low-ink 过线但未声明 (EXPERIENCE.md Accessibility / DESIGN.md Colors)。*Fix:* 修正数值并补两条声明，亮色变体补齐后一并声明。

## 3. Component coverage — adequate

提取两 spine 全部组件名。双栖且有实规则：theater-tab、intel-card、drawer-panel（白盒抽屉，DESIGN 内显式中英映射）、budget-meter、source-health-dot（源健康行内）。仅 DESIGN 侧：hotkey-hint。仅 EXPERIENCE 侧：降噪直通（行为入口，非视觉组件，可接受）、新建幕僚对话框（Dialog 继承承载，符合继承模型）、源健康行（除状态点外继承 shadcn）、分页"加载更多"（Button 继承）。继承清单（Button/Card/Sheet/Dialog/Tabs/Badge/Sonner/Skeleton/DropdownMenu）与 EXPERIENCE 用途（骨架、toast）对得上。

### Findings
- **medium** `hotkey-hint` 在 DESIGN.Components 有视觉规格（4px 圆角等宽小方块），但 EXPERIENCE.Component Patterns 无行为行——显示/隐藏规则散落在 Responsive 表（"快捷键提示隐藏"）与 DESIGN 正文，行为表里这个组件不存在 (EXPERIENCE.md Component Patterns)。*Fix:* EXPERIENCE 增一行：呈现位置（Tab 行 / 卡片操作 / 速查）、≥1280px 显示、`?` 速查的展开行为。
- **low** 分页"加载更多"与源健康行仅 EXPERIENCE 有行为行，DESIGN 无对应视觉行也未点名归属（隐含 Button/默认样式继承）(DESIGN.md Components)。*Fix:* 在 DESIGN 继承清单点名或各补一行，避免下游当作未定义视觉。

## 4. State coverage — adequate

逐 IA 表面 walk：指挥台（冷加载 ✓ / 新战区空态 ✓ / 评估失败 ✓ / 源不健康顶栏 ✓ / 预算触顶顶栏 ✓ / 离线 ✓）；白盒抽屉（Backfill 进行中 ✓ / 草稿未保存离开 ✓）；新建幕僚对话框（失败重试且保留字段 ✓）；信息源管理（不健康 ✓）；设置（免打扰生效 ✓ / 预算触顶 ✓）。缺口集中在两个次级表面与两个首启态。

### Findings
- **medium** 灵感库表面无任何状态行：空收藏态、冷加载均缺 (EXPERIENCE.md State Patterns)。*Fix:* 增"灵感库空态"行（`display`："暂无收藏。" + 下一步引导，遵守不安抚语气）。
- **medium** 零战区首启态缺失：新战区空态只覆盖"已有幕僚的战区无情报"；首次部署（无任何幕僚）时 Tab 行只剩 `[+ 新建角色]`，指挥台主体显示什么未定义 (EXPERIENCE.md State Patterns)。*Fix:* 增首启空态行，指向新建幕僚（与 R3 入口闭环）。
- **medium** 信息源管理无空态/冷加载：A1 明示订阅清单开发前才给出，首启必然零源——这是必经状态 (EXPERIENCE.md State Patterns)。*Fix:* 增源管理空态行（引导添加首个源）。
- **low** 幕僚配置"保存失败"态未覆盖：离线 toast 是全局兜底，但保存失败与 Backfill 失败的区分、草稿是否保留未声明 (EXPERIENCE.md State Patterns)。*Fix:* 补一行（建议：保存失败 toast + 草稿保留 + 重试）。

## 5. Visual reference coverage — adequate

`mockups/`、`wireframes/`、`imports/` 清点：实际文件为 `.working/command-deck.html`、`.working/aide-drawer.html`（`imports/` 为空目录）。EXPERIENCE 在 IA 节集中链接两文件并声明 spine-wins-on-conflict（与 Drift 示例形态一致）；两 mock 内容与 spine 高度一致（四操作配键、评估失败卡、草稿徽章、预算摘要、源警示均对得上），无孤儿。

### Findings
- **medium** 链接路径不可解析：EXPERIENCE 引用 `mockups/command-deck.html`、`mockups/aide-drawer.html`，但仓库中不存在 `mockups/` 目录——文件实际在 `ux-intel-command-center/.working/` 下，下游按图索骥会扑空 (EXPERIENCE.md IA)。*Fix:* 把两 HTML 从 `.working/` 落到 `mockups/`（与引用路径一致），或改引用为 `.working/` 真实路径。

## 6. Bloat & overspecification — strong

EXPERIENCE 基本全表驱动：IA 的"服务"列与"表面闭环核验"句是覆盖声明而非需求复述（.memlog 证其为有意的闭环决策），Component Patterns 引 FR/AD 编号是交叉引用不是转写，Key Flows 叙事量为示例同档。DESIGN 的编辑性散文（战情室姿态）属其职权。像素级规格（3px 色条、2px 下划线、2s 呼吸）都是 token 覆盖不到的组件级视觉决定，不属过度规约。无下游不会读的章节。

### Findings
- **low** 断点降级行为两处重复：DESIGN Layout & Spacing 与 EXPERIENCE Responsive 各写一遍"768~1279 快捷键提示隐藏/卡片变窄" (DESIGN.md §Layout & Spacing; EXPERIENCE.md §Responsive)。*Fix:* 一处留全量、另一处指向（或维持现状接受低成本冗余）。

## 7. Inheritance discipline — strong

`sources` frontmatter 三条路径全部解析（initiative / prd / architecture 均存在）。旅程名与 PRD §2.3 逐字核对一致：UJ-1「指挥官的晨间战情巡查」、UJ-2「指挥官新建"独立开发"战区」、UJ-3「指挥官纠偏幕僚」零漂移。术语跨文件一致：战区/幕僚/搁置≠归档/白盒抽屉/Backfill/角标/灵感库全部按 PRD Glossary 使用；「角色」仅出现在界面文案 `[+ 新建角色]`，符合票据术语约束。组件名跨文件：theater-tab / intel-card / budget-meter / source-health-dot 双文件同名；drawer-panel↔白盒抽屉在 DESIGN 显式映射。EXPERIENCE 的 token 引用全部按名解析到 DESIGN。徽标：EXPERIENCE theater-tab 行把"归档即时从行中消失"引作 FR-4，归档行为本体是 FR-11（FR-4 是热键释放）——编号张冠李戴但内容正确。

### Findings
- **low** `hotkey-hint` 在 EXPERIENCE 以"快捷键提示"指称、未用组件名，跨文件映射靠推断（注意与 `?` 快捷键速查是两个东西）(EXPERIENCE.md Responsive / Interaction Primitives)。*Fix:* 用 `hotkey-hint` 名指称芯片组件，"速查"保留给 `?` 面板。

## 8. Shape fit — strong

DESIGN 八章节全部在场且序完全锁定：Brand & Style → Colors → Typography → Layout & Spacing → Elevation & Depth → Shapes → Components → Do's and Don'ts。EXPERIENCE 必备默认节齐全且与示例同序：Foundation → Information Architecture → Voice and Tone → Component Patterns → State Patterns → Interaction Primitives → Accessibility Floor → Responsive & Platform → Inspiration & Anti-patterns → Key Flows；触发节均在位（Responsive：多断点 ✓；Inspiration：有明确拒绝项 ✓）；无发明章节；引言 blockquote 声明分工与票据指针 ✓。frontmatter 形态与示例一致。无 findings。

## Mechanical notes

- **token 引用解析**：DESIGN YAML `components` 12 个 `{...}` 引用全解析；EXPERIENCE 正文 token 引用全解析。无断链。
- **旅程名逐字**：UJ-1/2/3 与 PRD §2.3（39~55 行）字节级一致（含引号形态）。
- **对比度实算**（供修正声明用）：priority #4CC38A 对 shadcn 暗底 ≈9.0:1；priority-foreground #08130D 对 priority ≈8.6:1；priority-ink #0E7A4A 对白 ≈5.4:1（EXPERIENCE 声明 4.6:1 偏低）；theater-active-ink #1E5FA8 对白 ≈6.5:1；score-low-ink #5B6B7A 对白 ≈5.5:1；health-bad #E06C75 对白 ≈3.2:1（仅非文本贴线过）；budget-warn #E5B567 对白 ≈1.9:1（双破）。
- **frontmatter 键集**：DESIGN 含 `status: draft`——design.md spec 键集（name/description/colors/typography/rounded/spacing/components）之外的附加键，无害，但注意两 spine 的 status 需在 Finalize 同步转 final。
- **`fontFeatureSettings` 越出 spec 键子集**：见 §2 medium finding。
- **FR 编号引用勘误**：EXPERIENCE theater-tab 行"归档即时从行中消失（FR-4）"应为 FR-11（FR-4 = 热键自动分配与释放）。
- **mock 与 spine 的 token 漂移**（spine-wins 已声明，无需改 spine，记录在案）：`command-deck.html` 将 `--priority-ink` 定义为 `#4CC38A`（DESIGN 中 priority-ink 为亮色态 `#0E7A4A`）；mock 使用自定义底盘色（`#0b0f14` 系）而非 shadcn 继承底色；mock 顶栏含"30 秒前更新"指示，spine 未提（如保留需进 spine，否则视为 mock 修饰）。
- **空目录**：`imports/` 为空，无孤儿引用问题。
