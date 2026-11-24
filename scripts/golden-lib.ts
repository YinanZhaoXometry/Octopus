/**
 * 金标校准纯逻辑（epic-9 票 01；golden.ts CLI 只做编排）。
 * OQ-8：score≥4 的 4 应是标出来的而非拍的——对照「人的判断」扫阈值矩阵。
 * 只读已录分数，零 LLM 调用；golden 文件为本地主权数据（data/ gitignored）。
 */

export interface GoldenRow {
  itemId: string;
  title: string;
  score: number | null;
  actionNote: string;
  url: string;
  label: 1 | 0 | null; // 1=该推（高优） 0=不该推 null=未标
}

/** 分层抽样：score≥3 全收（边界样本最贵）+ 低分随机补足到 n；同 itemId 去重（先到先得）。 */
export function stratifiedSample(rows: GoldenRow[], n: number): GoldenRow[] {
  const seen = new Set<string>();
  const boundary: GoldenRow[] = [];
  const low: GoldenRow[] = [];
  for (const r of rows) {
    if (seen.has(r.itemId)) continue;
    seen.add(r.itemId);
    ((r.score ?? 0) >= 3 ? boundary : low).push(r);
  }
  const fillCount = Math.max(0, n - boundary.length);
  const shuffled = [...low].sort(() => Math.random() - 0.5).slice(0, fillCount);
  return [...boundary, ...shuffled];
}

export interface ThresholdRow {
  threshold: number;
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  precision: number; // TP/(TP+FP)，分母 0 记 1（没预测高优就没有误报）
  recall: number; // TP/(TP+FN)，分母 0 记 1（没有该推样本召回无意义）
  f1: number;
}

/** 阈值矩阵：threshold 2~5 降序；score null 行跳过；label 为「该推(1)/不该推(0)」。 */
export function thresholdMatrix(labeled: Array<{ score: number | null; label: 1 | 0 }>): ThresholdRow[] {
  const usable = labeled.filter((x) => x.score !== null) as Array<{ score: number; label: 1 | 0 }>;
  const out: ThresholdRow[] = [];
  for (let threshold = 5; threshold >= 2; threshold--) {
    let tp = 0, fp = 0, tn = 0, fn = 0;
    for (const x of usable) {
      const predicted = x.score >= threshold;
      if (predicted && x.label === 1) tp++;
      else if (predicted && x.label === 0) fp++;
      else if (!predicted && x.label === 0) tn++;
      else fn++;
    }
    const precision = tp + fp > 0 ? tp / (tp + fp) : 1;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 1;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
    out.push({ threshold, tp, fp, tn, fn, precision, recall, f1 });
  }
  return out;
}

/** 阈值建议：满足 precision≥0.8 ∧ recall≥0.8 的最小阈值（阈值越低召回越高）；无双达标取最大 F1 行。 */
export function recommendThreshold(
  matrix: ThresholdRow[],
  minPrecision = 0.8,
  minRecall = 0.8,
): ThresholdRow | null {
  const both = matrix.filter((r) => r.precision >= minPrecision && r.recall >= minRecall);
  if (both.length > 0) return both.reduce((a, b) => (a.threshold < b.threshold ? a : b));
  if (matrix.length === 0) return null;
  return matrix.reduce((a, b) => (a.f1 >= b.f1 ? a : b));
}
