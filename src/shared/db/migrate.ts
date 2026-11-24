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
  try {
    migrate(drizzle(db), {
      migrationsFolder: join(process.cwd(), "src", "shared", "db", "migrations"),
    });
  } catch (e) {
    // 两宿主共享卷、同时首启会抢跑迁移（都见空账本）——后到的 CREATE TABLE
    // 撞"already exists"即前一个已把它建好，视同已应用；其余错误照常抛。
    if (!/already exists/i.test(String(e))) throw e;
  }
}
