---
type: spec
phase: phase-1-v1
epic: epic-6-v1-polish
board: docs/initiative-intel-command-center/tickets/epic-v1-polish/epic-v1-polish.md
spec: spec.md
status: ready-for-agent
created: 2026-11-24
---

# Spec — epic-6 v1 微调：写者断言·全文抓取·备份策略

Status: ready-for-agent (2026-11-24)
需求源：AD-18（五断言进 CI——②缺位）、AD-5（表域写者）、AD-8（唯一出站抓取面）、R6（FR-16/17 抓取纪律 + 正文清洗升级）、FR-24（评估输入边界）、PRD §7（数据主权→备份）、spine Deferred（备份策略）与 epic-2 memlog Deferred（readability 全文抓取）。grill Round 1 四决议全按推荐落定（2026-11-24）。

## Problem Statement

三件互相独立的收尾欠账：

1. 架构门 AD-18 说五断言进 CI，实际只有 ①③④⑤——表域写者归属无人看守，模块写错表 CI 拦不住，只能靠评审记忆（恰是 AD-18 要防的事故）。
2. 评估读到的正文是 feed 自带正文而非原文全文：HN 这类纯链接源 body 近乎为空，幕僚评分基于残缺上下文，action_note 质量打折。
3. 数据库零备份纪律：磁盘一坏，永久保留的个人决策档案（评估/幕僚配置/收藏，PRD §7 数据主权承诺）全失。

## Solution

补齐 AD-18② 表域写者断言（正则扫 SQL 写语句按 AD-5 归属比对模块）；抓取阶段对短正文条目经既有 FetcherPort 抓原文页、readability 提取正文覆盖 `body_text`（失败降级 feed 正文、不计源健康度）；worker 每日自产 SQLite 备份（备份 API、7 份轮换）+ `just backup` 手动触发 + AGENTS.md Gotchas 写恢复方法。

## User Stories

1. As 指挥官（builder）, I want CI 里有表域写者断言，so that 任何模块写错归属表在 `just spec` 即红，不必等评审发现（AD-18②/AD-5）。
2. As 指挥官, I want 评估读到原文全文而非 feed 摘要，so that 幕僚评分基于完整上下文、action_note 更准（FR-24 输入质量升级）。
3. As 指挥官, I want 已给全文的 RSS 源不重复抓文章页，so that 对源站点礼貌、带宽零浪费（FR-17 纪律）。
4. As 指挥官, I want 文章页抓取失败或 robots 禁止时降级保留 feed 正文，so that 情报照常入库、升级不引入新失败面。
5. As 指挥官, I want 数据库每日自动备份且保留最近 7 份，so that 磁盘故障最多丢一天数据（数据主权落底）。
6. As 指挥官, I want `just backup` 手动立即备份，so that 大改 schema / 升级前可主动留档。
7. As 指挥官, I want 备份位置/轮换/恢复方法写进 AGENTS.md Gotchas，so that 未来会话和未来的我知道怎么救数据。

## Implementation Decisions

- **断言②（AD-18②，缝 B）**：AD-5 归属表**硬编码在 `tests/architecture.test.ts` 内**（从 spine AD-5 表抄录、注释标来源；与既有四断言同构——grill Q1）。扫描 = 源码内 SQL 写语句字符串正则（`INSERT INTO <t>` / `UPDATE <t>` / `DELETE FROM <t>`；运行时已验证全部 better-sqlite3 原生 SQL，无 drizzle 查询构建器写路径），按文件路径映射模块、比对允许写者。完整语义：`usage_log`/`llm_receipts` append-only（只许 INSERT，AD-7）；`jobs` INSERT 允许 command+pipeline 双写者（AD-5 释疑行：worker 自产运维 tick），UPDATE/DELETE 仅 pipeline。断言消息写「违反 AD-5 哪行归属、防什么事故」。matcher 抽纯函数，测试内 fixture 字符串验证匹配逻辑（epic-4 keyGuard 纯函数先例）。
- **全文抓取（R6 清洗升级；epic-2 两度 Deferred 由此闭合）**：fetch 阶段落 raw_entry 后，清洗后正文 **< 500 字**才抓条目 URL 原文页（grill Q2：已给全文的源零重复抓）。抓取**经既有 FetcherPort `fetch(url)`**——robots/SSRF/UA/20s 超时全部既有纪律（AD-8），**零新端口零新缝**（grill 接缝确认）。提取用 `@mozilla/readability`（spine Stack 定档 0.6.0）；提取结果截 **20k 字**上限防巨页灌库（评估侧 FR-24 的 4000 字截断不变，无信息损失面）。**覆盖 `raw_entries.body_text`**（grill Q3：feed 摘要无保留价值，raw_entries→items 聚合链零改动）。文章页抓取并发上限 4；条目级失败只记结构化日志——**降级保留 feed 正文、不计入源健康度**（FR-16 语义 = feed 抓取，不动）。**不追溯**：仅升级后新抓条目生效，存量 raw_entries 不回抓。
- **备份（spine Deferred「备份策略」由此闭合）**：worker 每日自产 `platform.backup` job（dedupe `backup:<LOCAL_TZ 日期>`，retention.sweep 同款形状；`platform.heartbeat` 运维前缀先例）。better-sqlite3 `db.backup()`（SQLite 备份 API，WAL 下一致快照）写 `./data/backups/octopus-YYYYMMDD.db`，按日期文件清点**保留 7 份**轮换（grill Q4）。`jobs.type` 闭合枚举（AD-18⑤）同步新类型。`just backup` recipe 手动触发同一路径；备份目录随 `./data` 已 gitignored。恢复方法写 AGENTS.md Gotchas（停双宿主 → 换库文件 → 起）。
- **State truth**：无新 env（三项全走既有 env 与实现常量）。`just backup` recipe 触发三文件同步纪律：AGENTS.md Commands 节条目 + Gotchas 恢复方法与 justfile 同 commit；CI 不变（`just spec` 门未动）。
- **术语**：无新领域术语（「feed 自带正文」vs「原文全文」以 PRD §3 既有词汇表达，C10 不动）。

## Testing Decisions

- 只测外部行为：断言② = fixture 违规片段过纯函数 matcher 断红 + 存量全仓扫描断绿（正例回归）；全文抓取 = fixture FetcherPort 灌 feed + 文章页 canned HTML，断言 `raw_entries.body_text` 最终值（覆盖成功/失败降级/robots 禁止降级/阈值之上零文章请求——port 记录调用次数）；备份 = 落盘文件重新打开读出原行 + 8 份假 dated 文件清点后剩最新 7 份。
- 缝：缝 A（一次性 SQLite 文件跑真代码，不 mock DB）+ 缝 B（AD-18 源码静态扫描）全既有，**零新缝**；FetcherPort fixture 注入为 epic-2 既有先例。
- 真网冒烟一次：种子源真抓一轮，抽查 `body_text` 长度分布变化（短正文条目应变全文）。

## Out of Scope

- 相似度阈值调参 / SSE 升级 / 自适应抓取频率——真实使用或 key 门控，spine Deferred 维持。
- 停留记忆 localStorage → preferences 迁移——owner 落选（epic 壳 Boundaries 已记）。
- litestream / 远端备份——机器级灾难恢复超出单机主权定位，未取。
- 存量 raw_entries 的全文回填。
- FR-16 源健康度语义变更（文章页失败不计入，规则本身不动）。

## Further Notes

- grill Round 1 四问 owner 全按推荐落定（2026-11-24「k」+请继续）；三项 scope 由代理按推荐代选（owner 未答复选择提示），epic 壳 Boundaries 有记录，可随时推翻。
- readability 的 Deferred 出处是 epic-2 memlog 决议与 `feeds.ts` 注释（不在 spine Deferred 节）；「备份策略」在 spine Deferred 节。两处闭合均不改 spine/epic-2 历史 final 文本，以实现落地 + memlog 行为凭据。
- 500 字阈值与 20k 上限为实现常量，实测后可调（非结构决策，不必回 spine）。
