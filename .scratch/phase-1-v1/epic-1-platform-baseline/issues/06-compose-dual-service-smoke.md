# 06: compose 双服务 + 冒烟

**What to build:** 一条 `docker compose up` 拉起一切：一个镜像两个服务（app / worker 换入口），共享 SQLite 卷，`DATABASE_PATH` 注入两服务。此后 epic-1 的 Done-when 第一条由人工冒烟承载（不进 CI）。

**Blocked by:** 05

**Status:** ready-for-agent

- [ ] 镜像基于 node:22-slim，pnpm frozen 构建，两服务共用同一镜像不同入口
- [ ] compose 双服务共享卷；重启容器后数据保留（C5 冒烟）
- [ ] `just up` 后人工冒烟清单全过（见票尾）
- [ ] 冒烟为人工验收，不进 CI
- [ ] `just spec` 不受影响仍绿

## 人工冒烟清单

1. `docker compose up` 一条命令，app 与 worker 都起来。
2. 浏览器开心跳端点：200，db=ok，worker 有新鲜 tick。
3. worker 日志看到周期心跳与领取行。
4. `docker compose restart` 后再开心跳端点：数据仍在（卷生效）。
