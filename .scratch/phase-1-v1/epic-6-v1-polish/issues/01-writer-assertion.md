# 01: AD-18② 表域写者断言 — 五断言全齿

**What to build:** CI 架构门补第五条（AD-18②）：源码内 SQL 写语句（`INSERT INTO / UPDATE / DELETE FROM`）正则扫描，按文件路径映射模块、比对 AD-5 表域归属表。违规写表的源码在 `just spec` 即红——表域所有权从此由 CI 看守，不再靠评审记忆。

**Blocked by:** None

**Status:** done 2026-11-24

- [x] matcher 纯函数：SQL 写语句提取（语句类型 + 表名），fixture 违规片段断红、合法片段断绿（epic-4 keyGuard 纯函数先例）
- [x] AD-5 归属表硬编码测试内（raw_entries/items/item_sources/evaluations/notifications/source_health/roles/sources/read_state/favorites/preferences + append-only usage_log/llm_receipts（AD-7 只许 INSERT）+ jobs 特例（INSERT=command+pipeline 双写者（AD-5 释疑：worker 自产运维 tick）、UPDATE/DELETE 仅 pipeline）），注释标 spine AD-5 来源
- [x] 存量全仓扫描绿（pipeline/roles/sources/command/shared 各域真实源码为正例回归）
- [x] 断言消息写「违反 AD-5 哪行归属、防什么事故」（AD-18 对断言消息的要求）
- [x] `just spec` 全绿
