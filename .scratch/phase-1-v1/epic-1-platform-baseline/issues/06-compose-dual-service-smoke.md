# 06: compose 双服务 + 冒烟

**What to build:** 一条 `docker compose up` 拉起一切：一个镜像两个服务（app / worker 换入口），共享 SQLite 卷，`DATABASE_PATH` 注入两服务。此后 epic-1 的 Done-when 第一条由人工冒烟承载（不进 CI）。

**Blocked by:** 05

**Status:** done 2026-11-24（phase/1-v1）

- [x] 镜像基于 node:22-slim，pnpm frozen 构建，两服务共用同一镜像不同入口（app=`next start`，worker=`tsx worker.ts`）
- [x] compose 双服务共享卷 octopus-data@/data；`docker compose restart` 后心跳数据保留（C5 冒烟实测）
- [x] `just up` 后人工冒烟清单全过：up 单命令双服务 / heartbeat 200 三方绿 / worker 日志见 boot+周期 tick（07:55:00 分钟边界）/ restart 持久 / down
- [x] 冒烟为人工验收，不进 CI
- [x] `just spec` 不受影响仍绿（19/19 + tsc）

冒烟途中加固（属本票交付）：
- TS 7 移除 `baseUrl`（容器构建暴露，dev 懒类型检查漏过）→ tsconfig 改纯 paths
- better-sqlite3 缺类型 → `@types/better-sqlite3`
- **门上漏洞补上**：`just spec` 增加 `tsc --noEmit`（此前 TS 错误只能在 docker build 炸出）——三文件同步（justfile/AGENTS/CI 随 `just spec` 自动继承）
- 两宿主同时首启抢跑迁移 → runMigrations 容忍 "already exists"（后到视同已应用），其余错误照抛

## 人工冒烟清单

1. `docker compose up` 一条命令，app 与 worker 都起来。
2. 浏览器开心跳端点：200，db=ok，worker 有新鲜 tick。
3. worker 日志看到周期心跳与领取行。
4. `docker compose restart` 后再开心跳端点：数据仍在（卷生效）。
