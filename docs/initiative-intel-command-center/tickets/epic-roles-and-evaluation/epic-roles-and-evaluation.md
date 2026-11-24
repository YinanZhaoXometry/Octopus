---
type: epic
title: "幕僚工厂与评估引擎"
parent: initiative-intel-command-center
covers: ["R3", "R4", "R7"]
after: ["epic-ingest-pipeline"]
refined: true
risk: high
---

# 幕僚工厂与评估引擎

## Description

系统的心脏，两半一体：**前半（roles 模块）**——两字段新建 → 参谋长生草稿（10s 内）→ 白盒抽屉（表单/Prompt 双视图 + 粗筛词表 + 快捷操作建议只读）保存生效（prompt_version 内容哈希随编译落库）；归档/恢复、热键唯一。**后半（评估引擎）**——按活跃幕僚动态装载、单一组装器（数据/指令分离 + Zod）、边界重采样（首采 3/4 二次采样均值过阈）、llm_receipts 回执缓存（同输入重跑免费、unknown 不自动重发）、粗筛 + 日预算护栏、Backfill（24h 窗口、按幕僚原子、幂等、不推送）。收尾：每战线 30~50 条金标 + 门槛扫描。

## Outcome

指挥官 30 分钟内能把一条新战线变成有内容的战区（UJ-2），且每条评估可追溯、可免费重跑、花销有顶。

## Done when

- [ ] 两字段 → 参谋长 → 白盒抽屉 → 保存生效全链路可演示；未保存草稿不进导航不参与评估（FR-10）。
- [ ] 白盒抽屉双视图同源；表单改动实时同步 Prompt 视图；prompt_version 随保存更新；evaluations 行记录之。
- [ ] 评估：粗筛先行 → 边界重采样 → schema 校验失败重试一次 → 手动重评路径可用。
- [ ] 回执：同逻辑键重跑零新增成本；超时进 unknown 且不自动重发。
- [ ] 预算：日 token 护栏触顶暂停（指挥台可见）、次日 LOCAL_TZ 00:00 恢复。
- [ ] Backfill：24h 窗口按幕僚短事务原子覆盖、dedupe_key 幂等、origin=backfill 不触发推送。
- [ ] 金标：每战线 ≥30 条人工标注（含双向错例），门槛扫描报告落 docs/。

## Boundaries

- 卡片上的降噪直通按钮与四操作交互属 epic-4（抽屉本体属本 epic）；角标计数逻辑属 epic-4。
- Must not change：AD-4（单一组装器/数据位）、AD-7（usage_log + 回执唯一通道，含参谋长调用）、AD-9（rules 唯一事实源）、AD-13（backfill 不推）。
- Touch point：`roles` 模块、pipeline 评估阶段、`shared/ports` LLM/embedding 适配器与计量、`llm_receipts`/`usage_log` 表。

## References

- spec（前半）— `../../../../.scratch/phase-1-v1/epic-3-roles-and-evaluation/spec.md`（**refine 产物 2026-11-24**：grill 一问——无 key 手动起草兜底；schema/编译器/热键/参谋长契约全定夺）

- parent — `../../initiative-intel-command-center.md`（R3、R4、R7）
- architecture — `../../architecture-intel-command-center/architecture-intel-command-center.md`（AD-3/4/7/9/11/12/13/16、AIHOT 采纳注记）
- prd — `../../prd-intel-command-center/prd-intel-command-center.md`（FR-8~14、FR-21~24、§9 OQ-8）
- ux — `../../ux-intel-command-center/EXPERIENCE.md`（白盒抽屉行/新建幕僚对话框/Backfill 状态）· DESIGN.md（drawer-panel）

## Notes

- 并行提示：**前半 = Wave 1 泳道 B**（只依赖 epic-1 的 schema/ports，与泳道 A/C 并行）；**后半 = Wave 2 汇流**（需泳道 A 的 items）。refine 时按此拆故事泳道。
- requirements 于 refine 时落档。
