# 02: 短正文全文抓取 — readability 升级评估输入

**What to build:** 抓取阶段升级（epic-2 两度 Deferred 闭合）：落 raw_entry 后，清洗正文 < 500 字的条目经既有 FetcherPort `fetch(url)` 抓原文页，`@mozilla/readability` 提取正文（截 20k 字）覆盖 `raw_entries.body_text`——评估（FR-24 4000 字截断）从此读全文而非 feed 摘要。已给全文的 RSS 源零重复抓；文章页失败/robots 禁止降级保留 feed 正文、只记结构化日志、**不计源健康度**（FR-16 语义不动）；并发上限 4；不追溯存量条目。

**Blocked by:** None

**Status:** ready-for-agent

- [ ] readability 提取纯函数：fixture HTML → 提取正文；script/style 剥离；20k 截断
- [ ] fetchStage 集成：阈值之上零文章请求（fixture port 调用计数证明）；阈值之下抓取成功覆盖 body_text
- [ ] 降级三态：HTTP 失败 / robots Disallow / 提取空 → 保留 feed 正文 + 日志，源健康度不变
- [ ] SSRF/robots/UA/超时纪律经既有 FetcherPort 生效（AD-8 零新抓取通道，无新端口方法）
- [ ] 真网冒烟：种子源真抓一轮，抽查短正文条目 body_text 变全文、全文源条目无文章请求
- [ ] `just spec` 全绿
