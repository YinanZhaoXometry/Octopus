/**
 * Next 服务启动钩子：迁移幂等应用（C5，state-in-DB 前提）。
 * worker 侧的启动迁移在 worker.ts 同样执行——两宿主各自保证 schema 就位。
 * Edge 运行时不加载原生模块（better-sqlite3 只属 nodejs runtime）。
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { openDb, defaultDbPath } = await import("./shared/db/connection");
  const { runMigrations } = await import("./shared/db/migrate");
  const db = openDb(defaultDbPath());
  runMigrations(db);
  db.close();
}
