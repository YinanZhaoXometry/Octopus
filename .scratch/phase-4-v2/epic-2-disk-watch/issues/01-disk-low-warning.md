# 01: counts diskLow + 顶栏警示 + compose 自启

**What to build:** `/api/counts` 加 `diskLow`（statfs DATABASE_PATH 卷，<2GB 常量）；顶栏 budgetPaused 同位显示磁盘警示；compose 双服务 `restart: unless-stopped`。

**Blocked by:** None

**Status:** done 2026-11-25

- [x] `shared/platform/disk.ts` 纯函数 + DISK_LOW_WATER_BYTES 常量
- [x] counts 路由接线（statfs 失败降级 false 不阻塞计数）
- [x] page.tsx Counts 类型 + 顶栏警示显示
- [x] docker-compose.yml app/worker restart: unless-stopped
- [x] `tests/diskWatch.test.ts` 边界矩阵；`just spec` 全绿
