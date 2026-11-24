# 01: golden.ts 标注工作流（sample/label/scan 三子命令）

**What to build:** 一套零 LLM 成本的校准工作流：分层抽样出 30~50 条覆盖分数段的标注集 → 键盘流逐条标「该推/不该推」→ 阈值矩阵扫描输出 Q1 的数据答案。纯逻辑（抽样/矩阵/建议）抽 scripts/golden-lib.ts 供测试。

**Blocked by:** None

**Status:** ready-for-agent

- [ ] 分层抽样纯函数：score≥3 全收 + 低分随机补足到 N + itemId 去重
- [ ] 阈值矩阵纯函数：N=2~5 各态 TP/FP/TN/FN + precision/recall/F1
- [ ] 建议纯函数：满足 P≥0.8 ∧ R≥0.8 的最小阈值；无达标 → 最大 F1 行
- [ ] CLI 三子命令：sample 写 data/golden/<roleId>.json（merge 不覆盖标注）、label 原模式键盘流（1/0/s/q）、scan 输出矩阵+建议
- [ ] 只读库零 LLM 调用；`just spec` 全绿
