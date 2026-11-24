/**
 * SM 计量取数（PRD §8，只读）：SM-2/SM-3/SM-5 自动；SM-1/SM-4 需指挥官自报（打印提示）。
 * 用法：pnpm exec tsx scripts/sm-metrics.ts
 */
import { openDb, defaultDbPath } from "../src/shared/db/connection";
import { runMigrations } from "../src/shared/db/migrate";
import { envStr, localDate } from "../src/shared/platform/env";

const db = openDb(defaultDbPath());
runMigrations(db); // 空库自举（只读取数前的 schema 就位）
const tz = envStr("LOCAL_TZ", "Asia/Shanghai");
const now = new Date().toISOString();
const today = localDate(now, tz);

// SM-2 连续两周每周打开 ≥5 天的战区数：代理指标 = read_state 按本地日去重的活跃天数/战区
const sm2 = db
  .prepare(
    `SELECT role_id, COUNT(DISTINCT substr(created_at, 1, 10)) AS days FROM read_state GROUP BY role_id`,
  )
  .all() as Array<{ role_id: string; days: number }>;
console.log("SM-2 战区节奏（read_state 活跃天数/战区，≥10 天≈两周每周 5 天达标）：");
for (const r of sm2) console.log(`  ${r.role_id}: ${r.days} 天`);

// SM-3 新幕僚保存 → 首条高优 ≤30 分钟
const sm3 = db
  .prepare(
    `SELECT r.id, r.created_at AS saved_at, MIN(e.updated_at) AS first_high
     FROM roles r JOIN evaluations e ON e.role_id = r.id AND e.state = 'scored' AND e.score >= 4
     GROUP BY r.id`,
  )
  .all() as Array<{ id: string; saved_at: string; first_high: string }>;
console.log("\nSM-3 幕僚保存 → 首条高优（目标 ≤30 分钟）：");
for (const r of sm3) {
  const minutes = Math.round((new Date(r.first_high).getTime() - new Date(r.saved_at).getTime()) / 60_000);
  console.log(`  ${r.id}: ${minutes} 分钟 ${minutes <= 30 ? "✓" : "✗（含 Backfill 触发时点差异，看明细）"}`);
}

// SM-5 幕僚自然新增 ≥1 个/月
const sm5 = db
  .prepare("SELECT substr(created_at, 1, 7) AS month, COUNT(*) AS n FROM roles GROUP BY month ORDER BY month")
  .all() as Array<{ month: string; n: number }>;
console.log("\nSM-5 幕僚新增/月：");
for (const r of sm5) console.log(`  ${r.month}: +${r.n}`);

// 今日推送/静默（R8 面数）
const push = db.prepare("SELECT origin, COUNT(*) AS n FROM notifications WHERE substr(pushed_at,1,10) = ? GROUP BY origin").all(today) as Array<{ origin: string; n: number }>;
console.log(`\nR8 今日通知：`, push.length ? push.map((p) => `${p.origin}=${p.n}`).join(" · ") : "无");

console.log(`
SM-1（每日资讯时长 ≤30 分钟 + 焦虑刻度下降）与 SM-4（幕僚规则微调率）需指挥官自报/人工核对，
不做自动取数（反指标防线：量只服务信号，不服务产量，PRD §8 SM-C1~3）。`);
db.close();
