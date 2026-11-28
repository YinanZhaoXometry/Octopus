/**
 * 金标门槛扫描（epic-3 壳收尾项的工具面）。
 * 用法：pnpm exec tsx scripts/golden-scan.ts <roleId> [golden/<roleId>.json]
 * 文件格式：[{ "text": "情报标题+正文", "expectHigh": true|false }, …]（每战线 30~50 条）。
 * 需要 LLM_API_KEY（真实调用；回执缓存使重跑免费）。
 * 输出：高优判定（score≥4）的 准确率/误报/漏报 + 每条明细——门槛扫描验证 score≥4。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { openDb, defaultDbPath } from "../src/shared/db/connection";
import { evaluateOne } from "../src/modules/pipeline/evaluator";
import { createOpenAILlm } from "../src/shared/ports/llm/deepseek";
import { createMeteredLlm } from "../src/shared/ports/metering";

async function main() {
  const roleId = process.argv[2];
  if (!roleId) {
    console.error("用法：tsx scripts/golden-scan.ts <roleId> [golden/<roleId>.json]");
    process.exit(1);
  }
  const file = process.argv[3] ?? join("golden", `${roleId}.json`);
  const cases = JSON.parse(readFileSync(file, "utf8")) as Array<{ text: string; expectHigh: boolean }>;
  const transport = createOpenAILlm();
  if (!transport) {
    console.error("需要 LLM_API_KEY（金标扫描是真实评估）。配置后重跑。");
    process.exit(1);
  }
  const db = openDb(defaultDbPath());
  const llm = createMeteredLlm(db, transport);
  const role = db.prepare("SELECT * FROM roles WHERE id = ?").get(roleId) as any;
  if (!role) {
    console.error(`角色不存在：${roleId}`);
    process.exit(1);
  }
  let tp = 0, tn = 0, fp = 0, fn = 0;
  const now = new Date().toISOString();
  for (const c of cases) {
    const r = await evaluateOne(db, {
      llm,
      role: { id: role.id, compiledPrompt: role.compiled_system_prompt, promptVersion: role.prompt_version, noiseKeywords: role.noise_keywords ?? "" },
      item: { id: `golden-${role.id}-${tp + tn + fp + fn}`, title: c.text.slice(0, 80), body: c.text },
      origin: "realtime",
      now,
    });
    const gotHigh = r.state === "scored" && (r.score ?? 0) >= 4;
    if (c.expectHigh && gotHigh) tp++;
    else if (!c.expectHigh && !gotHigh) tn++;
    else if (!c.expectHigh && gotHigh) fp++;
    else fn++;
    console.log(`${gotHigh === c.expectHigh ? "✓" : "✗"} 期望${c.expectHigh ? "高优" : "非高优"} 实得 ${r.state}${r.score !== undefined ? `/${r.score}` : ""} — ${c.text.slice(0, 40)}`);
  }
  const total = tp + tn + fp + fn;
  console.log(`\n门槛扫描（score≥4）：准确 ${(tp + tn)}/${total} · 误报 ${fp} · 漏报 ${fn}`);
  console.log(`指标：precision=${tp + fp ? (tp / (tp + fp)).toFixed(2) : "—"} recall=${tp + fn ? (tp / (tp + fn)).toFixed(2) : "—"} （壳收尾目标：每战线 30~50 条金标，验证 score≥4）`);
  db.close();
}
void main();
