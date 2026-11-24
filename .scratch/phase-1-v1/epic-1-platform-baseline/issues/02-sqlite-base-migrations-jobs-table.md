# 02: SQLite 基座 + 迁移机制 + jobs 表

**What to build:** 数据库访问纪律立起来：连接配置只存在于 shared/db 一处（WAL、busy_timeout、synchronous），任何宿主不得散落 PRAGMA。可重放迁移基座：drizzle-kit 生成 SQL 文件入库，启动时按序幂等应用（已应用版本记账）。jobs 表就位，列满足 AD-11 所需。`DATABASE_PATH` 成为代码读的第一个 env：`.env.example` 恰好列它，双向闭环断言④从此活起来。

**Blocked by:** 01

**Status:** done 2026-11-24（phase/1-v1）

- [x] 连接 PRAGMA 单处配置：journal_mode=WAL、busy_timeout=5000、synchronous=NORMAL；缝 A 验证 PRAGMA 真实生效
- [x] 迁移对一次性 DB 应用两次，schema 不变（幂等，缝 A）— drizzle 记账表 no-op
- [x] jobs 表就位：type / status / claimed_at / dedupe_key 等满足 AD-11；dedupe_key 唯一索引（重复键插入炸，测试覆盖）
- [x] `DATABASE_PATH` 被代码读、`.env.example` 恰好列它，断言④双向闭环绿（红→绿落地）
- [x] sqlite-vec 不进本票（epic-2 再说）
- [x] `just spec` 绿（6/6）；三文件同步未破
