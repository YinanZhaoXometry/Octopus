---
type: epic
title: "Phase2/E3：评估校准工具包"
parent: initiative-intel-command-center
covers: ["R7"]
after: ["epic-cn-sources-rsshub"]
refined: true
risk: low
---

# Phase2/E3：评估校准工具包

## Description

OQ-8 落地（「score≥4 的 4 应是标出来的而非拍的」）+ 151 条真实评分 0 高优的校准刚需。golden-scan（epic-3 交付）升级为完整标注工作流：

1. **抽样**——按幕僚从 evaluations 抽 30~50 条，覆盖分数段（含低分中偶尔的边界样本）。
2. **标注**——CLI 键盘逐条过（键盘纪律同 deck：j/k 或方向键浏览、1/0 标「该推/不该推」、Esc 存盘续标），标注落本地 JSON（金标文件，gitignored 或入 .scratch 待定）。
3. **门槛扫描**——对金标跑 `score ≥ N`（N=2~5）精确率/召回率矩阵 → 阈值建议输出。

## Outcome

owner 花约半小时标注后，拿到有数据支撑的阈值策略（全局或按幕僚差异化=Q1 的回答材料）；评估质量从「感觉」变「度量」。

## Done when

- [ ] `golden.ts sample`：分层抽样（≥3 全收+低分补足）、merge 不覆盖已有标注。
- [ ] `golden.ts label`：CLI 键盘流（1/0/s/q）存 `data/golden/<roleId>.json`（gitignored）。
- [ ] `golden.ts scan`：阈值 2~5 矩阵（P/R/F1）+ 双达标最小阈值建议（否则最大 F1）。
- [ ] 纯函数测试全绿 + `just spec` 全绿；标注动作挂 owner（同 epic-3 先例）。

## Boundaries

- 工具只读评估结果，不改任何表（写者域不变，AD-5）。
- Must not change：评估契约（FR-22/AD-4）；阈值语义仍全局 `score≥4` 直至 owner 依数据定夺。
- 不做：阈值差异化实现（Q1 等扫描结果）；标注 UI 页面（CLI 足够，单用户）。

## Notes

- owner 授权自主推进；标注动作本身挂 owner（约 30 分钟），工具就位即 epic 代码面收官。
- refine 走 nz 工程链（2026-11-25，自主模式）：零 LLM 调用（对照已录分数，与 golden-scan.ts 的重评型扫描分工）；纯函数抽 golden-lib.ts 供 vitest；golden 文件落 data/golden/（gitignored 本地主权）。
- spec — `../../../../.scratch/phase-2-v2/epic-3-eval-calibration/spec.md`
