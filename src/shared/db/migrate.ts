import { join } from "node:path";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import type { Db } from "./connection";

/**
 * 迁移应用（幂等）：drizzle 自带已应用版本记账（__drizzle_migrations），
 * 重复调用是 no-op。app（instrumentation）与 worker（入口）启动时各调一次。
 * 迁移目录按进程工作目录解析——Next 会打包 instrumentation（import.meta.dirname
 * 指向 bundle），三宿主（next dev / worker / compose）统一以仓库根为 cwd。
 */
export function runMigrations(db: Db): void {
  migrate(drizzle(db), {
    migrationsFolder: join(process.cwd(), "src", "shared", "db", "migrations"),
  });
}
