import { openDb, defaultDbPath } from "../../shared/db/connection";

/**
 * 三方健康（command 模块：只读流水线域，AD-5 写者不破）。
 * worker 活性 = jobs 表最近完成的 platform.heartbeat 行——不加新表（spec 定夺）。
 * db 探测只读（SELECT 1）：写路径由启动迁移证明，健康检查不制造垃圾写。
 * AD-15：变更感知统一走 command 的轻量端点/轮询，此函数是它的数据面。
 */

/** 新鲜阈值：tick 间隔 1 分钟 + 30 秒余量。 */
export const WORKER_FRESH_SECONDS = 90;

export interface Health {
  app: "ok";
  db: "ok" | "error";
  worker: { lastTick: string; fresh: boolean } | null;
  detail?: string;
}

export function health(dbPath: string = defaultDbPath(), now = new Date().toISOString()): Health {
  let db;
  try {
    db = openDb(dbPath);
  } catch (e) {
    return { app: "ok", db: "error", worker: null, detail: String(e) };
  }
  try {
    db.prepare("SELECT 1").get();
    const row = db
      .prepare(
        "SELECT completed_at FROM jobs WHERE type='platform.heartbeat' AND status='done' ORDER BY completed_at DESC LIMIT 1",
      )
      .get() as { completed_at: string } | undefined;
    const worker = row
      ? {
          lastTick: row.completed_at,
          fresh:
            new Date(now).getTime() - new Date(row.completed_at).getTime() <=
            WORKER_FRESH_SECONDS * 1000,
        }
      : null;
    return { app: "ok", db: "ok", worker };
  } catch (e) {
    return { app: "ok", db: "error", worker: null, detail: String(e) };
  } finally {
    db.close();
  }
}
