import { describe, it, expect } from "vitest";
import {
  stratifiedSample,
  thresholdMatrix,
  recommendThreshold,
  type GoldenRow,
} from "../scripts/golden-lib";

// 缝 A：校准纯函数（epic-9 票 01）——抽样/矩阵/建议，golden.ts CLI 只做编排。

function row(itemId: string, score: number | null): GoldenRow {
  return { itemId, title: `T-${itemId}`, score, actionNote: `N-${itemId}`, url: `https://x/${itemId}`, label: null };
}

describe("分层抽样（≥3 全收 + 低分随机补足到 N）", () => {
  it("score≥3 全收，低分补足到 N，itemId 去重", () => {
    const rows: GoldenRow[] = [
      row("b1", 3), row("b2", 4), row("b2", 4), // b2 重复条目（同 itemId 不重复抽）
      row("l1", 1), row("l2", 2), row("l3", 1), row("l4", 2), row("l5", 1),
    ];
    const picked = stratifiedSample(rows, 5);
    expect(picked).toHaveLength(5);
    expect(picked.map((r) => r.itemId)).toContain("b1");
    expect(picked.map((r) => r.itemId)).toContain("b2");
    expect(new Set(picked.map((r) => r.itemId)).size).toBe(5);
    expect(picked.filter((r) => (r.score ?? 0) >= 3)).toHaveLength(2); // 边界全收
    expect(picked.filter((r) => (r.score ?? 0) < 3)).toHaveLength(3); // 低分补足
  });

  it("N 不足时有多少给多少；score null 视作低分层", () => {
    const rows: GoldenRow[] = [row("b1", 3), row("n1", null), row("l1", 1)];
    const picked = stratifiedSample(rows, 10);
    expect(picked).toHaveLength(3);
  });
});

describe("阈值矩阵（N=2~5）", () => {
  it("各阈值 TP/FP/TN/FN 与 precision/recall/F1 正确", () => {
    const labeled = [
      { score: 5, label: 1 as const },
      { score: 3, label: 1 as const }, // 该推但分不高 → 低阈值才召回
      { score: 4, label: 0 as const }, // 分够但人不推 → 高阈值误报
      { score: 1, label: 0 as const },
      { score: 2, label: 1 as const },
      { score: null, label: 1 as const }, // 无分数行跳过
    ];
    const m = thresholdMatrix(labeled);
    expect(m.map((r) => r.threshold)).toEqual([5, 4, 3, 2]);
    const t3 = m.find((r) => r.threshold === 3)!;
    // 阈值3：predict high = {5,4,3}；label high = {5,3,2} → TP={5,3}=2, FP={4}=1, FN={2}=1, TN={1}=1
    expect(t3).toMatchObject({ tp: 2, fp: 1, fn: 1, tn: 1 });
    expect(t3.precision).toBeCloseTo(2 / 3);
    expect(t3.recall).toBeCloseTo(2 / 3);
    expect(t3.f1).toBeCloseTo(2 / 3);
    const t5 = m.find((r) => r.threshold === 5)!;
    expect(t5).toMatchObject({ tp: 1, fp: 0, fn: 2, tn: 2 });
    expect(t5.precision).toBe(1);
  });
});

describe("阈值建议（P≥0.8 ∧ R≥0.8 最小阈值；否则最大 F1）", () => {
  it("存在双达标 → 最小达标阈值", () => {
    const m = [
      { threshold: 5, tp: 1, fp: 0, tn: 2, fn: 2, precision: 1, recall: 0.33, f1: 0.5 },
      { threshold: 4, tp: 3, fp: 0, tn: 2, fn: 0, precision: 1, recall: 1, f1: 1 },
      { threshold: 3, tp: 3, fp: 1, tn: 1, fn: 0, precision: 0.75, recall: 1, f1: 0.86 },
    ];
    expect(recommendThreshold(m)?.threshold).toBe(4); // 4 双达标且为最小（5 也达标但阈值更高=更小召回）
  });

  it("无双达标 → 最大 F1 行", () => {
    const m = [
      { threshold: 5, tp: 1, fp: 0, tn: 1, fn: 3, precision: 1, recall: 0.25, f1: 0.4 },
      { threshold: 3, tp: 2, fp: 1, tn: 1, fn: 1, precision: 0.67, recall: 0.67, f1: 0.67 },
      { threshold: 2, tp: 3, fp: 2, tn: 0, fn: 0, precision: 0.6, recall: 1, f1: 0.75 },
    ];
    expect(recommendThreshold(m)?.threshold).toBe(2); // 最大 F1
    expect(recommendThreshold([])).toBeNull();
  });
});
