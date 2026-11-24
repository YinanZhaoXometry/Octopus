import { index, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

/**
 * jobs.type 闭合枚举（AD-11）：新类型必须先入此枚举与断言⑤的测试，再使用。
 * 枚举由断言⑤（源码扫描）守卫；本表是唯一权威定义处。
 */
export const JOB_TYPES = [
  "fetch.tick",
  "evaluate.item",
  "evaluate.backfill",
  "notify.push",
  "retention.sweep",
  "platform.heartbeat",
] as const;

export type JobType = (typeof JOB_TYPES)[number];

export const JOB_STATUSES = ["pending", "processing", "done", "failed"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

/**
 * job 机制（AD-11）。领取 = 单条原子 UPDATE…RETURNING；processing 行带租约
 * （claimed_at 超 10 分钟可被重新领取）；dedupe_key 唯一索引 = 入队幂等。
 * 时间戳 ISO-8601 UTC（Conventions）。
 */
export const jobs = sqliteTable(
  "jobs",
  {
    id: text("id").primaryKey(),
    type: text("type").notNull(),
    status: text("status").notNull().default("pending"),
    dedupeKey: text("dedupe_key"),
    payload: text("payload"),
    createdAt: text("created_at").notNull(),
    claimedAt: text("claimed_at"),
    completedAt: text("completed_at"),
    lastError: text("last_error"),
  },
  (t) => [
    uniqueIndex("jobs_dedupe_key_uk").on(t.dedupeKey),
    index("jobs_status_idx").on(t.status),
  ],
);
