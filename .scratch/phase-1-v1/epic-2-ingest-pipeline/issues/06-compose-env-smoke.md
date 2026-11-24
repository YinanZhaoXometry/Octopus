# 06: compose env 注入 + 人工冒烟

**What to build:** compose 给 app/worker 挂 `env_file: .env`（FETCH_INTERVAL_MIN / EMBEDDING_* 注入，DATABASE_PATH 保持卷路径）；`.env.example` 终态核对；人工冒烟：`just up` → 管理页确认种子 HN 源 → 等一个 tick（或把 FETCH_INTERVAL_MIN 调小）→ items 出现、健康度绿、日志见抓取行。

**Blocked by:** 04, 05

**Status:** ready-for-agent

- [ ] compose 双服务 env_file 注入；`.env.example` 与代码读值双向闭环绿
- [ ] 人工冒烟清单全过（真网络）：HN 源抓取成功、items 落库、健康度绿、（如有 key）聚合归并与 usage_log 行
- [ ] 壳 Done-when 核验勾选；map 漂移同 commit 修正
