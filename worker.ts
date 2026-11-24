import { schedule } from "node-cron";
import { openDb, defaultDbPath } from "./src/shared/db/connection";
import { runMigrations } from "./src/shared/db/migrate";
import { tick } from "./src/modules/pipeline/scheduler";
import { logEvent } from "./src/shared/platform/log";
import { createHttpFetcher } from "./src/shared/ports/fetcher/http";

// worker 服务入口（spine Structural Seed）：node-cron 每分钟 tick。
// 同镜像换入口（compose 里 command 与 app 不同）；DB 由 DATABASE_PATH 指向共享卷。
const db = openDb(defaultDbPath());
runMigrations(db);
logEvent({ module: "worker", stage: "boot", db: defaultDbPath() });

const fetcher = createHttpFetcher(); // AD-8：全系统唯一出站 HTTP 面

schedule("* * * * *", () => {
  void tick(db, { now: new Date().toISOString(), fetcher });
});

// 进程启动立即跑一次，不等第一分钟边界——冒烟时不用干等 60 秒。
void tick(db, { now: new Date().toISOString(), fetcher });
