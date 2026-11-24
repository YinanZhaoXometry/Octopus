---
type: spec
phase: phase-1-v1
epic: epic-2-ingest-pipeline
board: docs/initiative-intel-command-center/tickets/epic-ingest-pipeline/epic-ingest-pipeline.md
status: ready-for-agent
created: 2026-11-24
---

# Spec — epic-2 摄取流水线：真实情报入库

Status: ready-for-agent (2026-11-24)

## Problem Statement

指挥官现在只有一个空壳系统：没有情报进来。价值主张的第一环（后台持续抓取多源、清洗、去重、聚合）不存在——幕僚评估、指挥台、推送全部空转。本 epic 打通「订阅源 → 抓取 → 清洗 → 去重 → 聚合落 items」整条链，交付第一个可摸的 demo：添加真实 RSS/HN 订阅后情报自动入库。

## Solution

worker 的 tick 循环自产 `fetch.tick` job（每分钟扫描到期源）；fetcher 端口适配器（SSRF 私网拦截 + robots 尊重）抓 RSS/HN/arXiv 三种 feed；正文清洗后经规范化 URL 去重落 raw_entries；聚合阶段经 embedding 相似度归并出 items（无 key 降级全 1:1）；源管理页（第一个真 UI，shadcn/Tailwind）CRUD/暂停/健康度；>48h 旧文档发现即归档（AD-17）。人工冒烟：订阅 HN 官方 RSS，一个 tick 后 items 出现。

## User Stories

角色：**指挥官**（运营者）、**builder**。

1. As 指挥官, I want 在管理页添加 RSS/HN/arXiv 订阅（标题+URL+类型）, so that 后台自动抓取我关心的源（R5/FR-15）。
2. As 指挥官, I want 暂停/恢复一个源, so that 暂时不想看的源停止抓取但配置保留（R5）。
3. As 指挥官, I want 删除一个源而已入库情报保留, so that 删源不删情报（R5）。
4. As 指挥官, I want 看到每个源的健康度（健康/不健康、连续失败数、上次抓取）, so that 断源的源一眼可见（R5/FR-16）。
5. As 指挥官, I want 管理页顶栏警示不健康源数量, so that 数据可能缺失时立刻知道（R5；指挥台顶栏渲染属 epic-4，数据本票就位）。
6. As 指挥官, I want 抓取默认 30 分钟一轮、env 可调, so that 频率随我的需要调（R6/FR-18）。
7. As 指挥官, I want 同一 URL 只入库一次, so that 重复条目不刷屏（R6/FR-19）。
8. As 指挥官, I want 多源同一事件归并为一条情报、卡片显示 N 来源徽章, so that 我按情报读而不是按来源读（R6/FR-20）。
9. As 指挥官, I want 超过 48 小时的旧文档入库但被标记归档, so that 历史存量不制造虚假"今天有料"、不烧后续评估预算（AD-17）。
10. As 指挥官, I want 抓取遵守 robots.txt、指数退避、单源间隔下限, so that 我的抓取器不当流氓（R5/FR-17, AD-8）。
11. As 指挥官, I want 私网地址的源 URL 无法进入, so that SSRF 攻击面被封（C3/AD-8）。
12. As builder, I want raw_entries 与 items 分表、item_sources 记成员关系, so that 聚合身份稳定、已读/收藏/已推锚点不漂（AD-14）。
13. As builder, I want URL 规范化单点在 shared/db, so that 去重规则永不分裂（AD-6，断言③守）。
14. As builder, I want 每次 embedding 调用记 usage_log 台账, so that 成本可审计（AD-7；预算判定与回执 epic-3 随 LLM 落地）。
15. As builder, I want sqlite-vec 向量表就位（原始 DDL）, so that 相似度归并有物理基础（AD-12/AD-14）。

## Implementation Decisions

grill 决策（owner 2026-11-24 四问全按推荐）：

- **种子源**：种子迁移只放 HN 官方 RSS（`https://news.ycombinator.com/rss`）；其余源指挥官拿到清单后在管理页自加（A1）。
- **无 embedding key 降级**：聚合阶段查不到 key/扩展不可用时，全部 raw_entries 1:1 生成 items（AD-14 原生路径），不丢数据；key 配好后新条目开始参与相似度归并，已生成 items 不回溯重并（canonical 稳定）。
- **抓取测试缝**：pipeline 测试注入 fixture FetcherPort（喂录好的 RSS/XML 字符串）；DB 全走真 SQLite。真网络抓取留一次人工冒烟（订阅 HN → 跑 tick → items 出现）。SSRF/robots 在 fetcher 适配器单测（本地 http fixture + 私网拒绝）。
- **UI 时机**：shadcn/ui + Tailwind 4 本票引入（UX spine 已定档；暗色默认），管理页即用；epic-4 指挥台复用。

spec 内技术定夺：

- **表**（AD-5 域归属）：`sources`（sources 模块写：kind/title/url/is_paused）；`source_health`（pipeline 写：last_fetch_at/consecutive_failures/is_healthy/next_fetch_at/last_error——调度运行态按 spine 归 health 不混入配置表）；`raw_entries`（url_hash UK、source_id FK **ON DELETE SET NULL**——删源不删情报的物理实现）、`items`（title/body_clean/published_at/archived_on_arrival）、`item_sources`、`usage_log`（append-only）。
- **调度**：worker tick 每分钟自产 `fetch.tick`（dedupe 每分钟一键）；stage 扫 `next_fetch_at <= now` 且未暂停的源逐个抓取。成功 → next = now + `FETCH_INTERVAL_MIN`（默认 30）；失败 → 指数退避 `min(720, 30×2^(n-1))` 分钟；单源间隔下限常量 5 分钟（即使 FETCH_INTERVAL_MIN 调小也不许戳穿）。
- **健康度**（R5）：连续 ≥5 次失败 → is_healthy=false；一次成功 → 复原 + 计数清零。
- **清洗**：feed 自带正文（description/summary）剥 HTML + 空白规整即 body_clean；**全文 readability 抓取列 Deferred**（摘要深度对 demo 足够，全页抓取翻倍网络与复杂度，指挥官用了觉得不够再上）。
- **URL 规范化**（AD-6，单点 shared/db）：小写 host、去 fragment、去尾斜杠、剥跟踪参数（utm_*/fbclid/gclid/...）。url_hash = sha256(规范化URL)。
- **旧档准入**（AD-17）：发现时间 - 发布时间 > 48h → raw_entry 与 item 双双 `archived_on_arrival=true`；不参与聚合活跃窗口；不进角标/推送（后续 epic 消费该标志）。无发布时间的条目按「新」处理。
- **fetcher 端口**（AD-8）：仅 http/https；域名解析后拦截私网/环回/链路本地；robots.txt 按主机缓存、Disallow 即跳过；RSS/HN/arXiv 三个 feed 适配器同走此端口。
- **embedding 端口**（AD-3/AD-16）：openai-compatible `/embeddings`（智谱 embedding-3，2048 维）；每次调用插 usage_log（caller=aggregate）；无 key/扩展失败 → 聚合降级 1:1。回执层（llm_receipts）epic-3 随 LLM 落地。
- **sqlite-vec**：迁移内原始 DDL 建 `items_vec`（vec0, 2048 维）；扩展经 better-sqlite3 loadExtension 加载；加载失败的机器记 Gotcha、聚合走降级路径。
- **compose**：app/worker 增 `env_file: .env`（FETCH_INTERVAL_MIN/EMBEDDING_* 注入，`.env.example` 同步扩）。

## Testing Decisions

- 缝 A 不变（真 SQLite + 真代码），端口注入按 AD-3 设计意图用于外部世界：fixture FetcherPort（录好的 RSS/XML）、fake EmbeddingPort（可控向量）。
- 抓取 stage：fixture feed → raw_entries/items 落库正确、url_hash 去重（同 URL 二次入 feed 只有一行）、>48h 旧文双标记、健康度转移（5 败→不健康→1 成→复原）、退避序列与 5 分钟下限。
- 聚合：同向量两条目 → 合并一 item 两成员、item id 稳定（第二次归并不换 id）、canonical=最早发布、无 key 全 1:1。
- fetcher 适配器：私网/环回 URL 拒绝（本地 http server 不被连上即证拦截在前）、robots Disallow 跳过、正常路径 200。
- 人工冒烟（不进 CI）：`just up` → 管理页加 HN → 等 tick → 管理页与 API 见 items、健康度绿。

## Out of Scope

- 幕僚评估、角标、推送（epic-3/4/5）。
- LLM 调用、llm_receipts、日预算判定（epic-3；本票 embedding 只记账不判预算）。
- 全文 readability 抓取（Deferred）；误聚合拆分（v2）；RSSHub/中文生态源（v2）。
- 指挥台顶栏渲染（epic-4；本票只出数据）。
- 管理页样式精修（UX spine 完整视觉 epic-4 统一验）。

## Further Notes

- refine 走 nz 工程链（grill 四问 owner 全按推荐，2026-11-24）；壳 refined 落地时翻 true + memlog 行。
- 下一步 `/to-tickets` 切片；泳道分支 `phase/1-v1/epic-2-ingest-pipeline`，worktree `../octopus-phase-1-epic-2`。
- sqlite-vec 扩展若本机/镜像加载失败：记 Gotcha、聚合降级 1:1（grill 决议路径），不阻塞本 epic 完成定义——相似度归并待真实 key 环境。
