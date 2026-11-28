import { schedule } from "node-cron";
import { openDb, defaultDbPath } from "./src/shared/db/connection";
import { runMigrations } from "./src/shared/db/migrate";
import { ensureVec } from "./src/shared/db/vec";
import { tick } from "./src/modules/pipeline/scheduler";
import { logEvent } from "./src/shared/platform/log";
import { createHttpFetcher } from "./src/shared/ports/fetcher/http";
import { createOpenAIEmbedding } from "./src/shared/ports/embedding/openai";
import { createOpenAILlm } from "./src/shared/ports/llm/deepseek";
import { createMeteredEmbedding, createMeteredLlm } from "./src/shared/ports/metering";
import { createWebPush } from "./src/shared/ports/push/webpush";
import { createBarkPush } from "./src/shared/ports/push/bark";
import { createTelegramPush } from "./src/shared/ports/push/telegram";
import { createEmailPush } from "./src/shared/ports/push/email";

// worker 服务入口（spine Structural Seed）：node-cron 每分钟 tick。
// 同镜像换入口（compose 里 command 与 app 不同）；DB 由 DATABASE_PATH 指向共享卷。
const db = openDb(defaultDbPath(), { allowExtension: true }); // sqlite-vec（有 embed 才用得上）
runMigrations(db);
const rawEmbed = createOpenAIEmbedding(); // 无 key → null（聚合降级 1:1）
const rawLlm = createOpenAILlm(); // 无 key → null（评估 job 显式失败，FR-9 同款明确性）
const embed = rawEmbed ? createMeteredEmbedding(db, rawEmbed) : null;
const llm = rawLlm ? createMeteredLlm(db, rawLlm) : null;
const channels = [createWebPush(), createBarkPush(), createTelegramPush(), createEmailPush()].filter(
  Boolean,
) as import("./src/shared/ports/push").PushPort[]; // 通道数组（epic-10）：配啥推啥，全缺=通知关闭
if (embed) ensureVec(db);
logEvent({
  module: "worker",
  stage: "boot",
  db: defaultDbPath(),
  aggregation: embed ? "embedding" : "degraded-1to1",
});

const fetcher = createHttpFetcher(); // AD-8：全系统唯一出站 HTTP 面

schedule("* * * * *", () => {
  void tick(db, { now: new Date().toISOString(), fetcher, embed, llm, channels });
});

// 进程启动立即跑一次，不等第一分钟边界——冒烟时不用干等 60 秒。
void tick(db, { now: new Date().toISOString(), fetcher, embed, llm, channels });
