# 04: worker 宿主 — cron 心跳循环

**What to build:** worker 宿主跑起来：node-cron 每分钟 tick，领取到期 job 并执行完成，关键事件结构化日志（JSON 行含 module/stage/jobId）。epic-1 队列里只有 platform.heartbeat——它存在的意义就是证明领取循环端到端跑通，不是纸面设计。

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] tick 函数可手动触发（测试不靠真实等待）
- [ ] cron 装配 1 分钟间隔；进程长跑日志可见周期心跳
- [ ] 结构化日志字段齐：module / stage / jobId
- [ ] `just spec` 绿
