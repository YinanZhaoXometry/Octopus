# 02: aggregate.reembed 补算 job + 手动端点

**What to build:** 新 job `aggregate.reembed`（闭合枚举⑤同步）每日自产：扫 `embedding IS NULL` 非归档 items 按 10 条分块重嵌（块失败跳过继续，部分进度 OK）；`POST /api/re-embed` 手动端点（command 只 INSERT，分钟级独立 dedupe）；usage 同款记账——429 期降级条目自愈闭环。

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] 枚举⑤同步（schema JOB_TYPES + 测试 SPINE_ENUM 同 commit）
- [ ] runReembed：补算成功（null → 向量）、块失败跳过该批继续、幂等重跑（已补算不重嵌）
- [ ] 调度每日自产 dedupe `reembed:<LOCAL_TZ 日期>`（与 retention/backup 同款形状）
- [ ] `POST /api/re-embed` 202/queued；command 模块 submitReembed（写者域 AD-5 合规）
- [ ] usage 记账（caller=aggregate）；`just spec` 全绿
