/**
 * 手动立即备份（epic-6 票 03）：与 worker 每日自产 platform.backup 共用 runBackup
 * （备份 API 一致快照，DB 同目录 backups/ 下按 LOCAL_TZ 日期轮换保留 7 份）。
 * 用法：pnpm exec tsx scripts/backup-now.ts（或 just backup）
 */
import { join, dirname } from "node:path";
import { openDb, defaultDbPath } from "../src/shared/db/connection";
import { runMigrations } from "../src/shared/db/migrate";
import { envStr } from "../src/shared/platform/env";
import { runBackup } from "../src/modules/pipeline/backupStage";

async function main() {
  const dbPath = defaultDbPath();
  const db = openDb(dbPath);
  runMigrations(db); // 空库自举（与 sm-metrics 同款）
  const out = await runBackup(db, {
    backupDir: join(dirname(dbPath), "backups"),
    now: new Date().toISOString(),
    tz: envStr("LOCAL_TZ", "Asia/Shanghai"),
  });
  console.log(JSON.stringify({ module: "backup", event: "manual", path: out.path, kept: out.kept }));
  db.close();
}
void main();
