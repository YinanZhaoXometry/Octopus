---
type: epic-execution
phase: phase-1-v1
epic: epic-2-ingest-pipeline
board: docs/initiative-intel-command-center/tickets/epic-ingest-pipeline/epic-ingest-pipeline.md
spec: spec.md
branch: phase/1-v1/epic-2-ingest-pipeline
worktree: ../octopus-phase-1-epic-2
created: 2026-11-24
---

# epic-2 摄取流水线 — 切片看板

规则同 epic-1（见 `../epic-1-platform-baseline/epic.md`）：每票 commit 时 `just spec` 绿；三文件同步；状态随票落分支，合并回 main。本泳道单会话串行执行（owner 指示 Wave 1 单会话完成），但 worktree/分支纪律不变。

## 切片表

| # | 票 | 阻塞于 | 交付 | 状态 |
| --- | --- | --- | --- | --- |
| 01 ✅ | schema 扩展：URL 规范化单点 + 摄取六表 + env 扩 | — | sources/raw_entries/items/item_sources/source_health/usage_log 迁移 + url_hash 去重物理基础 + FETCH_INTERVAL_MIN/EMBEDDING_* 入闭环 | ✅ |
| 02 | fetcher 端口适配器：SSRF + robots + http | 01 | AD-8 安全抓取面：私网拒绝、robots Disallow 跳过、主机 robots 缓存 | ✅ |
| 03 | feed 适配器 + fetch.tick stage | 02 | RSS/HN/arXiv 解析 → 清洗 → 去重 → 旧档准入(AD-17) → 健康度/退避；调度接入 worker tick | ✅ |
| 04 | embedding 端口 + usage 计量 + 聚合 stage | 03 | 智谱适配器、usage_log 台账、item_sources 归并/canonical/降级 1:1、sqlite-vec | ✅ |
| 05 | sources 模块 + 管理页（shadcn 引入） | 01 | CRUD/暂停/删除(SET NULL)/健康度展示 + 不健康计数数据 + Tailwind/shadcn init | ✅ |
| 06 | compose env 注入 + 人工冒烟 | 04, 05 | env_file 接入；订阅 HN 真 tick 冒烟；壳 Done-when 核验 | ✅ |
