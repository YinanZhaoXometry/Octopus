import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import type { Db } from "./connection";

/**
 * 迁移应用（幂等）：drizzle 自带已应用版本记账（__drizzle_migrations），
 * 重复调用是 no-op。app（instrumentation）与 worker（入口）启动时各调一次。
 */
export function runMigrations(db: Db): void {
  migrate(drizzle(db), { migrationsFolder: `${import.meta.dirname}/migrations` });
}
