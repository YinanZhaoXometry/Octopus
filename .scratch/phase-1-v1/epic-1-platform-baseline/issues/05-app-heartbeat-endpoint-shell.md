# 05: app 心跳端点 + 空壳页真健康

**What to build:** 心跳端点只读返回三方健康：app 进程、DB 读写探测、worker 最近 tick。worker 活性从 jobs 表最近完成的 platform.heartbeat 行推导——**不加新表**，app 对 jobs 只读（写只归 pipeline，AD-2/AD-5 不破）。指挥台空壳页把三项健康显示出来。

**Blocked by:** 04

**Status:** ready-for-agent

- [ ] 端点返回三字段：app / db / worker（无 worker 运行记录时 worker=null）
- [ ] worker 活性只来自 jobs 表读；app 不写任何流水线域表
- [ ] 空壳页展示三项健康
- [ ] 端点处理器缝 A 可测（一次性 DB 文件）
- [ ] `just spec` 绿
