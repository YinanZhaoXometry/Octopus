import { mkdirSync, readdirSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { localDate } from "../../shared/platform/env";
import { logEvent } from "../../shared/platform/log";
import type { Db } from "../../shared/db/connection";

/**
 * platform.backup（epic-6 票 03，闭合 spine Deferred「备份策略」）：
 * better-sqlite3 备份 API（WAL 一致快照）写 DB 同目录 backups/ 下 octopus-<LOCAL_TZ 日期>.db，
 * 按日期文件清点保留最新 7 份轮换。数据主权（PRD §7）落底：最坏丢一天。
 * dedupe 与每日自产在 scheduler（backup:<LOCAL_TZ 日期>，retention.sweep 同款形状）。
 */

export const BACKUP_KEEP = 7;

export interface BackupResult {
  path: string;
  kept: number;
}

/** 手动与每日自产共用的唯一备份路径；目录不存在则建。 */
export async function runBackup(
  db: Db,
  opts: { backupDir: string; now: string; tz: string },
): Promise<BackupResult> {
  mkdirSync(opts.backupDir, { recursive: true });
  const day = localDate(opts.now, opts.tz); // en-CA：YYYY-MM-DD（横线名，字典序=时间序）
  const dest = join(opts.backupDir, `octopus-${day}.db`);
  await db.backup(dest); // 备份 API：在线一致快照，不需要停写

  // 轮换：只清点本命名模式的备份文件，其余（人工放的说明等）不动
  const backups = readdirSync(opts.backupDir)
    .filter((f) => /^octopus-\d{4}-\d{2}-\d{2}\.db$/.test(f))
    .sort(); // 日期名 = 字典序即时间序
  let kept = backups.length;
  for (const f of backups.slice(0, Math.max(0, kept - BACKUP_KEEP))) {
    unlinkSync(join(opts.backupDir, f));
    kept -= 1;
  }
  logEvent({ module: "pipeline", stage: "platform.backup", path: dest, kept });
  return { path: dest, kept };
}
