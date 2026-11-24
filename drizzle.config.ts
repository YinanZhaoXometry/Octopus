import { defineConfig } from "drizzle-kit";

// drizzle-kit 生成 SQL 迁移入库（不使用 push）：schema 演进每一步可追溯、
// 可重放（epic-1 spec 技术定夺）。sqlite-vec 的原始 DDL 到 epic-2 再处理（AD-12）。
export default defineConfig({
  dialect: "sqlite",
  schema: "./src/shared/db/schema.ts",
  out: "./src/shared/db/migrations",
});
