# 01: schema 扩展 — URL 规范化单点 + 摄取六表 + env 扩

**What to build:** 摄取域的物理基础：shared/db 的 URL 规范化单点（AD-6，断言③从此有真对象）；六张表迁移（sources / source_health / raw_entries(url_hash UK) / items / item_sources / usage_log）；FETCH_INTERVAL_MIN 与 EMBEDDING_* 进 .env.example（断言④随代码读自动收口）。

**Blocked by:** None

**Status:** ready-for-agent

- [ ] 规范化：小写 host / 去 fragment / 去尾斜杠 / 剥跟踪参数；url_hash=sha256；测试覆盖典型 URL
- [ ] 六表迁移幂等可重放；raw_entries.source_id ON DELETE SET NULL；dedupe 唯一索引在位
- [ ] usage_log 无 UPDATE 路径（append-only，AD-7）
- [ ] env 闭环绿（新读值随实现逐批进模板）
- [ ] `just spec` 绿；三文件同步未破
