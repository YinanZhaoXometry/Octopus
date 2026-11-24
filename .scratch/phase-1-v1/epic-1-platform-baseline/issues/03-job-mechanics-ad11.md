# 03: job 机制 — AD-11 全套

**What to build:** job 机制的四个行为成为真代码：原子领取（单条 UPDATE…RETURNING，双宿主永不双领取）、processing 租约超时回收、dedupe_key 幂等入队、jobs.type 闭合枚举。`platform.heartbeat` 作为第六枚举成员走 AD-11 正门（先进枚举与测试，再使用）。心跳 job 可被执行并留下完成戳——05 靠它推导 worker 活性。

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] 两个真实连接并发领取同一 pending job，恰好一个赢（缝 A，非 mock）
- [ ] 租约超时的 processing 行可被重新领取；租约时长与 now 参数注入（生产 10 分钟，测试短值），不真 sleep
- [ ] 同 dedupe_key 二次入队静默跳过
- [ ] type 闭合枚举 = spine 五成员 + platform.heartbeat；多一个少一个断言⑤都红
- [ ] 心跳 job 执行写完成戳（供 05 推导）
- [ ] `just spec` 绿
