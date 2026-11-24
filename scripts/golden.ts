/**
 * 金标标注工作流（epic-9 票 01；OQ-8 落地）。只读库、零 LLM 调用（对照已录分数）。
 * 用法：
 *   pnpm exec tsx scripts/golden.ts sample <roleId> [--n 40]   # 分层抽样写 data/golden/<roleId>.json
 *   pnpm exec tsx scripts/golden.ts label  <roleId>            # 键盘流标注：1=该推 0=不该推 s=跳过 q=存盘
 *   pnpm exec tsx scripts/golden.ts scan   <roleId>            # 阈值矩阵 + 建议（Q1 的数据答案）
 * 纯逻辑在 golden-lib.ts（有测试）；本文件只做 db 读取 / 文件 IO / raw-mode 键盘。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openDb, defaultDbPath } from "../src/shared/db/connection";
import { stratifiedSample, thresholdMatrix, recommendThreshold, type GoldenRow } from "./golden-lib";

function goldenPath(roleId: string): string {
  return join("data", "golden", `${roleId}.json`);
}

function loadGolden(roleId: string): GoldenRow[] {
  const p = goldenPath(roleId);
  if (!existsSync(p)) return [];
  return JSON.parse(readFileSync(p, "utf8")) as GoldenRow[];
}

function saveGolden(roleId: string, rows: GoldenRow[]): void {
  mkdirSync(join("data", "golden"), { recursive: true });
  writeFileSync(goldenPath(roleId), JSON.stringify(rows, null, 2));
}

function queryRows(roleId: string): GoldenRow[] {
  const db = openDb(defaultDbPath());
  try {
    return db
      .prepare(
        `SELECT e.item_id AS itemId, i.title, e.score, e.action_note AS actionNote,
                (SELECT MIN(r.url) FROM item_sources s JOIN raw_entries r ON r.id = s.raw_entry_id WHERE s.item_id = e.item_id) AS url
         FROM evaluations e JOIN items i ON i.id = e.item_id
         WHERE e.role_id = ? AND e.state = 'scored'`,
      )
      .all(roleId) as GoldenRow[];
  } finally {
    db.close();
  }
}

function sample(roleId: string, n: number): void {
  const fresh = queryRows(roleId);
  if (fresh.length === 0) {
    console.error("该幕僚暂无 scored 评估——先让流水线跑出数据再抽样。");
    process.exit(1);
  }
  const existing = loadGolden(roleId);
  const labeledIds = new Set(existing.filter((r) => r.label !== null).map((r) => r.itemId));
  const picked = stratifiedSample(fresh, n).map((r) => ({
    ...r,
    label: existing.find((e) => e.itemId === r.itemId)?.label ?? null, // 已有标注不覆盖
  }));
  const mergedMap = new Map<string, GoldenRow>();
  for (const r of [...existing, ...picked]) mergedMap.set(r.itemId, r); // 旧条目保留（标注历史）
  const merged = [...mergedMap.values()];
  saveGolden(roleId, merged);
  const unlabeled = merged.filter((r) => r.label === null).length;
  console.log(`golden 文件：${goldenPath(roleId)}（共 ${merged.length} 条，待标 ${unlabeled}，已标 ${merged.length - unlabeled}）`);
  console.log(`下一步：pnpm exec tsx scripts/golden.ts label ${roleId}`);
}

async function label(roleId: string): Promise<void> {
  const rows = loadGolden(roleId);
  if (rows.length === 0) {
    console.error(`golden 文件不存在——先 sample：tsx scripts/golden.ts sample ${roleId}`);
    process.exit(1);
  }
  const todo = rows.filter((r) => r.label === null);
  if (todo.length === 0) {
    console.log("全部已标注。扫描：pnpm exec tsx scripts/golden.ts scan " + roleId);
    return;
  }
  console.log(`键盘流标注（共 ${todo.length} 条待标）：1=该推  0=不该推  s=跳过  q=存盘退出\n`);
  process.stdin.setRawMode(true);
  process.stdin.resume();
  process.stdin.setEncoding("utf8");
  let index = 0;
  let dirty = false;
  const show = (r: GoldenRow, i: number) => {
    console.log(`[${i + 1}/${todo.length}] score=${r.score} · ${r.title}`);
    console.log(`  批注：${r.actionNote || "—"}`);
    if (r.url) console.log(`  原文：${r.url}`);
    process.stdout.write("  你的判断（1/0/s/q）：");
  };
  await new Promise<void>((resolve) => {
    show(todo[0], 0);
    process.stdin.on("data", (key: string) => {
      const r = todo[index];
      if (key === "q" || (key === "\u0003")) {
        process.stdin.setRawMode(false);
        console.log("\n存盘退出。");
        resolve();
        return;
      }
      if (key === "1" || key === "0") {
        r.label = key === "1" ? 1 : 0;
        dirty = true;
        saveGolden(roleId, rows); // 每标一条即存（中断不丢）
        console.log(`  → ${r.label === 1 ? "该推" : "不该推"} ✓`);
        index += 1;
      } else if (key === "s") {
        console.log("  → 跳过");
        index += 1;
      } else {
        return; // 其他键忽略
      }
      if (index >= todo.length) {
        process.stdin.setRawMode(false);
        console.log("\n全部处理完毕，已存盘。");
        resolve();
        return;
      }
      console.log();
      show(todo[index], index);
    });
  });
  if (dirty) console.log(`扫描：pnpm exec tsx scripts/golden.ts scan ${roleId}`);
}

function scan(roleId: string): void {
  const rows = loadGolden(roleId).filter((r) => r.label !== null) as Array<GoldenRow & { label: 1 | 0 }>;
  if (rows.length < 10) {
    console.error(`已标注 ${rows.length} 条——至少 10 条再扫描（建议 30~50）。继续：label ${roleId}`);
    process.exit(1);
  }
  const matrix = thresholdMatrix(rows);
  console.log(`金标 ${rows.length} 条（该推 ${rows.filter((r) => r.label === 1).length} / 不该推 ${rows.filter((r) => r.label === 0).length}）\n`);
  console.log("阈值 |  TP |  FP |  TN |  FN | precision | recall |   F1");
  for (const r of matrix) {
    console.log(
      `  ≥${r.threshold}  | ${String(r.tp).padStart(3)} | ${String(r.fp).padStart(3)} | ${String(r.tn).padStart(3)} | ${String(r.fn).padStart(3)} | ${r.precision.toFixed(2).padStart(9)} | ${r.recall.toFixed(2).padStart(6)} | ${r.f1.toFixed(2).padStart(5)}`,
    );
  }
  const rec = recommendThreshold(matrix);
  if (!rec) {
    console.log("\n无可用建议（样本不足）。");
    return;
  }
  const isBoth = rec.precision >= 0.8 && rec.recall >= 0.8;
  console.log(`\n建议：score ≥ ${rec.threshold}${isBoth ? "（双达标最小阈值）" : "（无双达标，最大 F1）"}——以此为 Q1（阈值按战区差异化）的数据起点。`);
}

async function main() {
  const [cmd, roleId, nArg] = process.argv.slice(2);
  if (!roleId || !["sample", "label", "scan"].includes(cmd ?? "")) {
    console.error("用法：tsx scripts/golden.ts sample|label|scan <roleId> [--n 40]");
    process.exit(1);
  }
  if (cmd === "sample") sample(roleId, Number(nArg?.replace("--n", "") ?? 40));
  else if (cmd === "label") await label(roleId);
  else scan(roleId);
}
void main();
