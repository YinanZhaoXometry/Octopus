# Validation Report — 个人情报指挥中心 (Intel Command Center)

- **DESIGN.md:** `ux-intel-command-center/DESIGN.md`
- **EXPERIENCE.md:** `ux-intel-command-center/EXPERIENCE.md`
- **Run at:** 2026-11-23

## Overall verdict

**rubric：adequate —— 形态优秀、承重决定有三处漏提交。**两 spine 紧贴 shadcn 示例形态（八章节序锁定、必备节齐全、旅程名逐字、token 引用全解析、术语零漂移），但 R8 推送载荷/跳转、卡片流构成裁决、budget-warn 亮色变体三处下游必踩。**可用性镜头：needs-revision（1C/5H）**——IME 键盘模型、搁置撤销、角标误清零、亮色 AA、aria-live 节流。**Finalize 处置：全部 critical/high 与绝大多数 medium 已当场修复**，明细见 `.memlog.md` 与双 spine 现文；报告（validation-report.html）保留审查时点的原始发现并标注修复状态。

## Category verdicts

- Flow coverage — adequate（修后：R5/R8 补 Flow 4/5，归档恢复落设置）
- Token completeness — adequate（修后：-ink 全配对、tnum 出非法键、悬空 token 删除）
- Component coverage — adequate（修后：hotkey-hint 行为行 + 继承归属点名）
- State coverage — adequate（修后：零幕僚首启/源管理空/灵感库空/保存失败/Backfill×预算 全补）
- Visual reference coverage — adequate（修后：mocks/ 落位）
- Bloat & overspecification — strong
- Inheritance discipline — strong（修后：FR 编号勘误、组件名统一）
- Shape fit — strong

## Findings by severity

### Critical (1)
**可用性** — IME 组合输入吞掉 s/x/n/? 且焦点作用域未定义（Interaction Primitives）
中文输入法激活时单键快捷键被组合输入截获；文本框内按 1~9 切战区还是输入数字未定义。
Fix: isComposing 守卫 + 焦点作用域规则 + Esc 例外。✓ 已修

### High (8)
**Flow** — R8 推送无 Key Flow、载荷与跳转未提交 ✓ 已修（Flow 4 + 深链规格）
**Flow** — 卡片流构成 PRD vs mock 冲突未裁决 ✓ 已修（IA"卡片流构成（裁决）"）
**Token** — budget-warn 无亮色变体（白底 1.9:1）✓ 已修（budget-warn-ink）
**可用性** — 搁置无撤销，误触静默丢失 ✓ 已修（toast + u，5s 窗口）
**可用性** — 角标可被扫键伪造清零 ✓ 已修（已读弱化非消失 + 标记未读恢复；FR-3 语义保留）
**可用性** — 亮色语义色 AA 失败 ✓ 已修（-ink 全配对实算）
**可用性** — aria-live 去抖 5s 无效 ✓ 已修（60s 合并 + 焦点抑制）
**调和** — 白盒抽屉缺粗筛词表与快捷操作建议两件生成物 ✓ 已修（抽屉行全列）

### Medium (10)
Backfill×预算暂停态缺 ✓ / R5 无旅程 ✓（Flow 5）/ 归档恢复无着陆 ✓（设置页）/ health-bad 亮变体 ✓ / fontFeatureSettings 非法键 ✓ / hotkey-hint 行为行 ✓ / 灵感库空态 ✓ / 零幕僚首启 ✓ / 源管理空态 ✓ / mockups 路径不可解析 ✓（已提升）

### Low (6)
priority-foreground 悬空 ✓ 删除 / 对比度声明不全 ✓ 全量实算 / 加载更多·源健康行视觉归属 ✓ / 保存失败态 ✓ / 断点重复（接受现状）/ hotkey-hint 指称 ✓

## Reviewer files

- `review-rubric.md`（8 类完整评审 + 机械注记）
- `review-usability.md`（15 条：1C/5H/4M/5L，含对比度验算）
- `reconcile-ticket.md`（票据/PRD 对账 5 gaps）
