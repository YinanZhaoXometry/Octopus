# 04: worker 宿主 — cron 心跳循环

**What to build:** worker 宿主跑起来：node-cron 每分钟 tick，领取到期 job 并执行完成，关键事件结构化日志（JSON 行含 module/stage/jobId）。epic-1 队列里只有 platform.heartbeat——它存在的意义就是证明领取循环端到端跑通，不是纸面设计。

**Blocked by:** 03

**Status:** done 2026-11-24（phase/1-v1）

- [x] tick 函数可手动触发（注入时钟，3 tests：首 tick 完成、同分钟 dedupe idle、次分钟周期新心跳）
- [x] cron 装配 1 分钟间隔（node-cron v4 `schedule`）；进程长跑的周期心跳复核归票 06 compose 冒烟——本票已验 boot 即 tick、入队/领取/完成日志链
- [x] 结构化日志字段齐：module / stage / jobId（shared/platform/log 一处产出）
- [x] `just spec` 绿（16/16）
