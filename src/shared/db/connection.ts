import Database from "better-sqlite3";

export type Db = Database.Database;

/**
 * AD-12：连接配置只允许存在于本函数一处。
 * journal_mode=WAL（双宿主并发读写）、busy_timeout=5000（写锁等待）、
 * synchronous=NORMAL（持久性与速度折中）。任何宿主不得自设 PRAGMA。
 * 任何宿主禁止超过 1 秒的写事务；评估计算（LLM 调用）永远在事务外。
 */
export function openDb(path: string): Db {
  const db = new Database(path);
  db.pragma("journal_mode = WAL");
  db.pragma("busy_timeout = 5000");
  db.pragma("synchronous = NORMAL");
  return db;
}

/** 默认库路径：env 可覆盖（AD-18④ 双向闭环盯住这里的读值）。 */
export function defaultDbPath(): string {
  return process.env.DATABASE_PATH ?? "./data/octopus.db";
}
