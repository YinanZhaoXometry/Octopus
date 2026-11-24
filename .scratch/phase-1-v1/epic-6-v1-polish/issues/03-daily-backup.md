# 03: 每日备份 + just backup — 数据主权落底

**What to build:** worker 每日自产 `platform.backup` job（dedupe `backup:<LOCAL_TZ 日期>`，`platform.heartbeat` 运维前缀先例；`jobs.type` 闭合枚举 AD-18⑤ 同步）：better-sqlite3 `db.backup()`（备份 API，WAL 一致快照）写 `./data/backups/octopus-YYYYMMDD.db`，按日期文件清点保留最新 7 份轮换；`just backup` recipe 手动触发同一路径；AGENTS.md Gotchas 写恢复方法、Commands 节同步（三文件纪律，与 justfile 同 commit）。

**Blocked by:** None

**Status:** ready-for-agent

- [ ] `platform.backup` 入 jobs.type 闭合枚举（枚举与⑤测试同 commit）
- [ ] 每日自产 dedupe：同日重跑不重复备份；备份文件重新打开能读出原行（WAL 一致性）
- [ ] 轮换：9 份假 dated 备份文件清点后剩最新 7 份
- [ ] `just backup` 手动触发成功；AGENTS.md Commands 节条目 + Gotchas 恢复方法与 justfile 同 commit
- [ ] `just spec` 全绿
