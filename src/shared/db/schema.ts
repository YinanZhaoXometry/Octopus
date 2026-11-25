import {
  blob,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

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
  "platform.backup", // epic-6 票 03：每日备份（worker 自产运维前缀）
  "aggregate.reembed", // epic-7 票 02：每日补算 null 向量（自愈闭环）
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

/* ── 摄取域（epic-2）。表域写者：sources→sources 模块；其余→pipeline（AD-5）── */

export const SOURCE_KINDS = ["rss", "hackernews", "arxiv"] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

/** 纯订阅配置（AD-5）；运行时健康/调度态在 source_health。 */
export const sources = sqliteTable("sources", {
  id: text("id").primaryKey(),
  kind: text("kind").notNull(),
  title: text("title").notNull(),
  url: text("url").notNull(),
  isPaused: integer("is_paused", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at").notNull(),
});

/** 运行时健康与调度态（R5/FR-16）：连续 ≥5 败→不健康，一次成功→复原清零。 */
export const sourceHealth = sqliteTable("source_health", {
  sourceId: text("source_id")
    .primaryKey()
    .references(() => sources.id, { onDelete: "cascade" }),
  lastFetchAt: text("last_fetch_at"),
  lastOkAt: text("last_ok_at"),
  consecutiveFailures: integer("consecutive_failures").notNull().default(0),
  isHealthy: integer("is_healthy", { mode: "boolean" }).notNull().default(true),
  nextFetchAt: text("next_fetch_at").notNull(),
  lastError: text("last_error"),
});

/** 抓取产物（AD-14）：url_hash UK = 去重物理基础；source_id SET NULL = 删源不删情报。 */
export const rawEntries = sqliteTable(
  "raw_entries",
  {
    id: text("id").primaryKey(),
    urlHash: text("url_hash").notNull(),
    url: text("url").notNull(),
    sourceId: text("source_id").references(() => sources.id, { onDelete: "set null" }),
    title: text("title"),
    bodyText: text("body_text"),
    publishedAt: text("published_at"),
    discoveredAt: text("discovered_at").notNull(),
    archivedOnArrival: integer("archived_on_arrival", { mode: "boolean" }).notNull().default(false),
    itemId: text("item_id"),
  },
  (t) => [
    uniqueIndex("raw_entries_url_hash_uk").on(t.urlHash),
    index("raw_entries_item_idx").on(t.itemId),
  ],
);

/** 聚合情报（AD-14）：canonical=最早发布成员；embedding 2048d（BLOB float32，可空）。 */
export const items = sqliteTable("items", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  bodyClean: text("body_clean"),
  publishedAt: text("published_at"),
  archivedOnArrival: integer("archived_on_arrival", { mode: "boolean" }).notNull().default(false),
  embedding: blob("embedding", { mode: "buffer" }),
  createdAt: text("created_at").notNull(),
});

/** 成员关系（AD-14）：新来源并入已有情报不换 item id。 */
export const itemSources = sqliteTable(
  "item_sources",
  {
    itemId: text("item_id")
      .notNull()
      .references(() => items.id, { onDelete: "cascade" }),
    rawEntryId: text("raw_entry_id")
      .notNull()
      .references(() => rawEntries.id, { onDelete: "cascade" }),
    createdAt: text("created_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.itemId, t.rawEntryId] })],
);

/** 计量台账（AD-7）：append-only，仅 INSERT；预算判定 epic-3 随 LLM 落地。 */
export const usageLog = sqliteTable("usage_log", {
  id: text("id").primaryKey(),
  caller: text("caller").notNull(),
  roleId: text("role_id"),
  model: text("model").notNull(),
  inputTokens: integer("input_tokens").notNull().default(0),
  outputTokens: integer("output_tokens").notNull().default(0),
  createdAt: text("created_at").notNull(),
});

/* ── 幕僚域（epic-3 前半）。表域写者：roles→roles 模块（AD-5/AD-9）── */

/**
 * 幕僚（PRD §3）：rules 三件套为唯一事实源，compiled_system_prompt 是其纯函数
 * 编译产物（roles 模块 compilePrompt）；手改 Prompt 置 prompt_overridden。
 * prompt_version = sha256(prompt) 前 10 位（AD-9）——措辞任何变化皆新版本。
 */
export const quickActionResults = sqliteTable("quick_action_results", {
  id: text("id").primaryKey(),
  itemId: text("item_id").notNull(),
  roleId: text("role_id").notNull(),
  action: text("action").notNull(),
  result: text("result").notNull(),
  createdAt: text("created_at").notNull(),
}, (table) => [uniqueIndex("qa_item_role_action_uk").on(table.itemId, table.roleId, table.action)]);

export const roles = sqliteTable(
  "roles",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    goal: text("goal").notNull(),
    inclusionRules: text("inclusion_rules").notNull().default(""),
    noiseRules: text("noise_rules").notNull().default(""),
    noiseKeywords: text("noise_keywords").notNull().default(""),
    reportFormat: text("report_format").notNull().default(""),
    quickActions: text("quick_actions"),
    compiledSystemPrompt: text("compiled_system_prompt").notNull(),
    promptOverridden: integer("prompt_overridden", { mode: "boolean" }).notNull().default(false),
    promptVersion: text("prompt_version").notNull(),
    hotkey: integer("hotkey"),
    scoreThreshold: integer("score_threshold"), // 可空 NULL=全局 4（epic-11：阈值按战区差异化，OQ-6）
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    // R1：热键随新建/归档自动分配释放且永不冲突——部分唯一索引兜底（仅活跃行占号）
    uniqueIndex("roles_hotkey_active_uk")
      .on(t.hotkey)
      .where(sql`is_active = 1 AND hotkey IS NOT NULL`),
  ],
);

/* ── 评估域（epic-3 后半）。表域写者：evaluations→pipeline（AD-4/AD-5）── */

/**
 * 评估（AD-4）：(item, role) 唯一、upsert 最新有效；state 记 scored/filtered/failed
 * ——粗筛命中取显式 filtered（FR-23），失败不进角标（FR-22）；origin 供 AD-13 只认 realtime。
 */
export const evaluations = sqliteTable(
  "evaluations",
  {
    itemId: text("item_id").notNull(),
    roleId: text("role_id").notNull(),
    state: text("state").notNull(),
    score: integer("score"),
    actionNote: text("action_note"),
    origin: text("origin").notNull(),
    promptVersion: text("prompt_version").notNull(),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.itemId, t.roleId] })],
);

/**
 * 回执层（AD-7，AIHOT 改形）：logic_key = caller:role_id:prompt_version:sha256(system+user)[:attemptTag]。
 * 先占位 pending 再发送；completed 同键复用零成本；超时/崩溃遗留 pending 超 30 分钟视同 unknown——
 * 不自动重发（人工重评才重发并覆盖，最坏多付一次）；供应商明确拒收 → failed 可重试。
 */
export const llmReceipts = sqliteTable(
  "llm_receipts",
  {
    id: text("id").primaryKey(),
    logicKey: text("logic_key").notNull(),
    caller: text("caller").notNull(),
    roleId: text("role_id"),
    promptVersion: text("prompt_version"),
    status: text("status").notNull(),
    model: text("model").notNull(),
    responseText: text("response_text"),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    createdAt: text("created_at").notNull(),
    completedAt: text("completed_at"),
  },
  (t) => [uniqueIndex("llm_receipts_logic_key_uk").on(t.logicKey)],
);

/* ── 指挥台状态域（epic-4 后半）。表域写者：command（AD-2/AD-5）── */

/** 已读/搁置按战区（幕僚）维度（AD-15）：snoozed=移出高优流不计角标；撤销=删行。 */
export const readState = sqliteTable(
  "read_state",
  {
    itemId: text("item_id").notNull(),
    roleId: text("role_id").notNull(),
    disposition: text("disposition").notNull(), // read | snoozed
    createdAt: text("created_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.itemId, t.roleId] })],
);

/** 灵感库（R2）：v1 单一收藏列表。 */
export const favorites = sqliteTable("favorites", {
  itemId: text("item_id").primaryKey(),
  createdAt: text("created_at").notNull(),
    note: text("note"), // 一句话为什么收藏（epic-12）
    tags: text("tags"), // JSON 字符串数组（epic-12）
});

/** 用户偏好（AD-5）：免打扰窗口（epic-5）、上次战区等 key-value。 */
export const preferences = sqliteTable("preferences", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

/* ── 通知与推送域（epic-5）。notifications 写者=pipeline（AD-13）；push_subscriptions 写者=command（注册面）── */

/** 已推唯一判据（AD-13）：(item, role) UK；origin pushed|dnd（静默即记账）。 */
export const notifications = sqliteTable(
  "notifications",
  {
    itemId: text("item_id").notNull(),
    roleId: text("role_id").notNull(),
    origin: text("origin").notNull(),
    pushedAt: text("pushed_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.itemId, t.roleId] })],
);

/** 推送订阅注册（FR-25）：endpoint UK；command 注册面写，pipeline 通知阶段只读。 */
export const pushSubscriptions = sqliteTable(
  "push_subscriptions",
  {
    id: text("id").primaryKey(),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [uniqueIndex("push_subscriptions_endpoint_uk").on(t.endpoint)],
);
