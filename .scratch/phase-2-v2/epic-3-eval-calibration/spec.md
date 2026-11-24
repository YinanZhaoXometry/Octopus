---
type: spec
phase: phase-2-v2
epic: epic-3-eval-calibration
board: docs/initiative-intel-command-center/tickets/epic-eval-calibration/epic-eval-calibration.md
spec: spec.md
status: ready-for-agent
created: 2026-11-25
---

# Spec — epic-9(E3) 评估校准工具包

Status: ready-for-agent (2026-11-25)
需求源：OQ-8（score≥4 的 4 应是标出来的而非拍的）+ 151 条真实评分 108×1/42×2/1×3、高优为零的校准刚需；R7/FR-22 评估契约。owner 授权自主推进。

## Problem Statement

推送/角标/阈值体验空转的根因未知：可能是 HN 内容确实不匹配，也可能是评估系统性偏严。没有「人的判断」做参照系，阈值策略（全局 4 或差异化=Q1）无法定夺。

## Solution

`scripts/golden.ts` 三子命令标注工作流，全部**只读库、零 LLM 调用**（对照已录分数，不重评）：

1. `sample <roleId> [--n 40]`：分层抽样——score≥3 的条目全收（边界样本最贵）+ 低分随机补足到 N；写 `data/golden/<roleId>.json`（data/ 已 gitignored，人的判断数据本地留存）。
2. `label <roleId>`：CLI 键盘逐条（`1`=该推 / `0`=不该推 / `s`=跳过 / `q`=存盘退出；显示标题/评分/批注/原文链接）——键盘纪律同 deck。
3. `scan <roleId>`：对已标注集跑阈值矩阵（N=2~5 的 TP/FP/TN/FN + precision/recall/F1）→ 阈值建议（满足 precision≥0.8 ∧ recall≥0.8 的最小阈值；否则最大 F1 行）。

原 `golden-scan.ts`（真跑 LLM 重评的稳定性扫描）保留原职责不动。

## User Stories

1. As 指挥官, I want 一条命令抽出覆盖分数段的标注集, so that 边界样本不漏、半小时能标完（OQ-8）。
2. As 指挥官, I want 键盘流逐条标注「该推/不该推」, so that 判断不经过任何表格编辑（FR-6 同款体验）。
3. As 指挥官, I want 一条命令拿到阈值矩阵与建议, so that Q1（阈值差异化）有数据答案。
4. As 指挥官, I want 标注存本地 gitignored 文件, so that 判断数据留在本地主权内。

## Implementation Decisions

- **纯逻辑抽库**：抽样策略与阈值矩阵为纯函数落 `scripts/golden-lib.ts`（vitest 可 import），`golden.ts` 只做 CLI 编排（db 读取/raw-mode 键盘/文件 IO）。
- **抽样**：score≥3 全收 + 低分随机补足（Math.random 现场抽即可）；重复运行不覆盖已有标注（merge by itemId）。
- **矩阵**：expectHigh = label(1)；score 缺失行跳过；输出按阈值降序表。
- **无 schema/env 变更**：纯脚本 + 纯函数，写者域零变化（AD-5 不涉）。

## Testing Decisions

- 缝 A 纯函数直测：分层抽样（边界全收、补足数量、去重）、矩阵（构造 TP/FP/FN 各态算 precision/recall/F1）、建议（双达标最小阈值 / 无达标取最大 F1）。CLI 键盘与文件 IO 人工冒烟。
- 原有 103 tests 不回归。

## Out of Scope

- 阈值差异化实现（Q1 等扫描结果再立项）；标注 UI 页面（CLI 足够）；LLM 重评型扫描（golden-scan.ts 原职责保留）。

## Further Notes

- owner 授权自主推进（2026-11-25）；标注动作本身挂 owner（约 30 分钟）——工具就位即代码面收官，同 epic-3 先例。
- 建议在加完中文源（E2）后标注，样本多样性更好；现有 HN 样本亦可先标。
