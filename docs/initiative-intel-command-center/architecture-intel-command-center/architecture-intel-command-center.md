---
name: '个人情报指挥中心（Intel Command Center）'
type: architecture-spine
purpose: build-substrate
altitude: initiative
paradigm: 'modular monolith; pipeline as pipes-and-filters with the database as inter-stage buffer (state-in-DB)'
scope: '全系统：指挥台 Web、幕僚工厂、抓取/聚合/评估流水线、推送、信息源管理'
status: final
created: '2026-11-23'
updated: '2026-11-23'
binds: [PRD FR-1~26, UJ-1~3, §7 约束, §5 永久 Non-Goals]
sources: ['../prd-intel-command-center/prd-intel-command-center.md', '../brief-intel-command-center/brief-intel-command-center.md', '../brief-intel-command-center/addendum.md']
---

# Architecture Spine — 个人情报指挥中心（Intel Command Center）

## Design Paradigm

**模块化单体（modular monolith）**，一个 Next.js 应用 + 一个 worker 进程，一个代码库四个模块；核心域采用 **pipes-and-filters，数据库（SQLite）作为级间缓冲**：

- 每个流水线阶段（抓取 → 清洗 → 去重 → 聚合 → 粗筛 → 评估 → 通知）是一个**幂等变换器**：从 DB 读"待处理"行，写回结果与状态，无内存中队列、无跨阶段直接调用。
- 阶段崩溃/重启后，僵尸领取由租约超时回收（AD-11），下一轮扫描自然续跑（state-in-DB 的直接推论）。
- Web 与 worker 是同构模块的两个宿主：Web 通过"写 job 行"请求流水线动作，消费与状态推进只在 worker。

```
src/
  modules/
    command/      # 指挥台：战区/角标/卡片/已读/搁置/收藏/偏好（读多写少）
    roles/        # 幕僚域：roles 配置、参谋长生成、白盒校验、热键分配
    pipeline/     # 流水线：七个阶段 + 调度 + job 领取（幂等变换器集合）
    sources/      # 信息源：订阅 CRUD（纯配置面）
  shared/
    db/           # schema、迁移、连接、PRAGMA（唯一 DB 访问面）
    ports/        # LLM、embedding、fetcher、push 的接口 + 适配器
    platform/     # usage 计量、SSRF 守卫、日志、env
```

## Invariants & Rules

### AD-1 — 流水线状态只存在于数据库

- **Binds:** FR-13, FR-17, FR-18, FR-22, FR-23；pipeline 模块全部阶段
- **Prevents:** 两个阶段经内存/事件总线耦合后，重启丢任务、Backfill 与即时评估各造一套重试语义
- **Rule:** 阶段间的一切交接经由 DB 行与状态字段（`pending/processing/done/failed`）；禁止进程内事件、内存队列、阶段函数直接链调。每阶段必须可重入：同输入重跑不产生重复副作用（配合 AD-4 upsert、AD-6 唯一约束、AD-11 幂等键达成）。

### AD-2 — Web 对流水线只投递 job，不触碰其内部

- **Binds:** FR-12（Backfill 入口）、FR-11（归档生效）、command 模块
- **Prevents:** UI 直调阶段函数绕过幂等锁与预算计量，形成第二条状态变更路径
- **Rule:** Web 侧对 `jobs` 表**只做 INSERT**（经 command 模块）；`jobs` 的 UPDATE/DELETE/消费只属于 pipeline（worker）。除 `jobs`、`read_state`、`favorites`、`preferences` 外，Web 不写任何流水线域表（表域见 AD-5）。

### AD-3 — 外部世界只经 ports

- **Binds:** FR-9, FR-22, FR-23, FR-25；shared/ports
- **Prevents:** LLM/embedding/推送供应商被硬编码进业务代码，换供应商（DeepSeek↔GLM）时各调用点分裂
- **Rule:** LLM 调用、embedding 调用、源抓取、推送发送各自只能经 `shared/ports` 的接口；适配器实现供应商细节。所有 LLM/embedding 调用必须穿过唯一计量包装（AD-7）——**包括参谋长的生成调用**。业务模块 import 端口接口，不得 import 适配器。

### AD-4 — 评估契约：数据与指令分离 + 单次强 schema

- **Binds:** FR-21, FR-22, FR-24
- **Prevents:** 两个 builder 各拼各的 prompt——注入面扩大、评估结果形状漂移
- **Rule:** 评估请求只由 pipeline 内**单一组装器**生成：幕僚 `compiled_system_prompt` 为指令位；情报标题/正文为数据位（定界符包裹、剥离指令样文本、截断 4000 字）；输出经 Zod schema 校验（`score` 1~5 整数 + `action_note` ≤40 字）。`evaluations` 行带 `origin`（`realtime | backfill`）与 `prompt_version`（AD-9 内容哈希——评估结果可追溯到幕僚措辞的具体版本），同一 `(item_id, role_id)` 只有最新一次有效评估（upsert），唯一约束在 DB 层。

### AD-5 — 表域单一写者（操作分域表）

- **Binds:** FR-3, FR-5, FR-6, FR-11, FR-21；全部模块
- **Prevents:** 同一表被两个模块写入导致的所有权含糊与双进程写冲突
- **Rule:** 写者归属按表固定：

| 表 | 写者 | 说明 |
| --- | --- | --- |
| `raw_entries` / `items` / `item_sources` / `evaluations` / `notifications` / `source_health` / `jobs`(UPDATE/DELETE) | pipeline | 流水线全域 |
| `jobs`(INSERT) | command | 仅投递（AD-2） |
| `roles` | roles 模块 | 幕僚配置 |
| `sources` | sources 模块 | 纯订阅配置；运行时健康在 `source_health` |
| `read_state` / `favorites` / `preferences` | command | 已读/搁置/收藏/用户偏好（含免打扰窗口、上次战区） |
| `usage_log` | ports 所在宿主 | **append-only，仅 INSERT**（AD-7） |
| `llm_receipts` | ports 所在宿主 | 付费调用占位/结果/unknown 状态（AD-7 回执层；SQLite 串行免 advisory lock） |

### AD-6 — 标识与去重的物理基础

- **Binds:** FR-19, FR-20；shared/db
- **Prevents:** 两个 builder 用不同 URL 规范化规则，去重各自为政
- **Rule:** `raw_entries.url_hash = sha256(规范化URL)` 唯一索引；规范化规则（去跟踪参、小写 host、去尾斜杠）只实现于 shared/db 一处。实体主键用 ULID（ulidx）；时间戳 ISO-8601 UTC 存储；一切"本地时钟"语义（次日 00:00、免打扰窗口、24h 回溯窗口）以 `LOCAL_TZ`（默认 Asia/Shanghai）折算。

### AD-7 — 成本护栏是唯一通道，计量是 append-only 台账

- **Binds:** FR-23, SM-C2/C3；shared/platform
- **Prevents:** 绕过计量的旁路 LLM 调用让日预算失效；双进程并发更新同一计数器行
- **Rule:** 粗筛（关键词命中即跳过）在评估组装器内、LLM 调用前执行；每次 LLM/embedding 调用由 ports 层**插入一行** `usage_log`（caller：`evaluate | backfill | meta`，role_id、tokens、model）——只插入、永不更新；预算判定 = 当日 `SUM(tokens)` 与 `LLM_DAILY_TOKEN_BUDGET`（默认 1,000,000 tokens/日）比较，触顶时 ports 拒绝调用并置指挥台可见状态。按幕僚/按调用方的计量由此台账派生。
  **回执层（AIHOT 采纳 2026-11-23）**：付费调用**先写 `llm_receipts` 占位再发送**——逻辑键 = `caller + role_id + prompt_version + sha256(输入)`；同键重跑直接复用已付答案（Backfill 重评、幕僚改 prompt 后的回溯重评从"重新花钱"变"免费"）；HTTP 返回先落原始响应与 usage，业务解析后同事务标 completed；**结果不明（超时/崩溃）= unknown，绝不自动重发**——恢复走既有的人工重评（FR-22），最坏多付一次。简化：不拆 attempts 子表、无 advisory lock（SQLite 单写串行天然满足）。

### AD-8 — 抓取安全边界

- **Binds:** FR-17；sources 模块、fetcher port
- **Prevents:** 抓取器实现者各自处理（或忽略）SSRF 与 robots
- **Rule:** 域名解析后拦截私网/环回/链路本地地址，统一在 fetcher port 实现；robots.txt 尊重与频率上限同层。信息源 URL 白名单仅经 sources 模块管理界面进入。卡片外链与任何出站 URL 校验复用同一解析器（AD-10）。

### AD-9 — 幕僚配置的编译一致性

- **Binds:** FR-4, FR-9, FR-10, FR-11；roles 模块
- **Prevents:** 表单规则与 `compiled_system_prompt` 双数据源漂移（白盒双视图各写一份）
- **Rule:** `rules`（结构化三件套）是唯一事实源；`compiled_system_prompt` 是其纯函数编译产物，保存时重编译——除非用户在高级模式手改（置 `prompt_overridden = true`，此后表单改动不再自动覆盖，需显式重置）。**每次编译/手改落库附内容哈希 `prompt_version = sha256(text) 前 10 位`（AIHOT 采纳）**：任何措辞修改都是新版本，`evaluations` 记录之（AD-4）、回执键含之（AD-7）——幕僚改版前后评估天然可比，"当时为何评 4 分"可追溯。热键唯一性由 roles 模块在分配/修改时校验（DB 唯一索引兜底）。幕僚归档（`is_active = false`）保存后：下一轮评估装载查询自然排除（FR-21）；进行中的该幕僚评估任务允许完成落库但通知阶段检查 `is_active` 后丢弃（见 AD-13）。

### AD-10 — 情报内容默认不可信

- **Binds:** FR-24；所有消费情报正文的代码
- **Prevents:** 抓取正文中的指令在渲染或后续 LLM 调用中被当作系统指令执行
- **Rule:** 情报标题/正文在 Web 渲染层按纯文本处理（转义，不渲染 HTML）；在 LLM 侧只进数据位（AD-4）；快捷操作与外部链接打开前经固定 URL 校验（http/https 且非私网——复用 AD-8 解析器）。

### AD-11 — job 机制：原子领取、租约回收、闭合类型

- **Binds:** FR-12, FR-13, FR-17, FR-18；pipeline 调度器
- **Prevents:** 两个 builder 各造领取/重试语义：双领取、僵尸行永久卡死、重复入队
- **Rule:** 领取 = 单条原子 `UPDATE jobs SET status='processing', claimed_at=now WHERE id=? AND status='pending' RETURNING *`；`processing` 行带租约，`claimed_at` 超时 10 分钟即可被重新领取（幂等性保证重跑无害）；入队幂等 = `dedupe_key` 唯一索引（如 `backfill:<role_id>:<date>`）；`jobs.type` 是 pipeline 内**闭合枚举**（`fetch.tick / evaluate.item / evaluate.backfill / notify.push / retention.sweep`），新类型必须先入枚举再使用。

### AD-12 — SQLite 双进程纪律

- **Binds:** FR-13, FR-3；shared/db、两个宿主
- **Prevents:** app/worker 双写者下的锁饿死与 `SQLITE_BUSY` 崩溃；Backfill 长事务阻塞 Web 写
- **Rule:** 连接配置只在 shared/db 一处：`journal_mode=WAL`、`busy_timeout=5000`、`synchronous=NORMAL`；任何宿主禁止超过 1 秒的写事务——Backfill 的按幕僚原子提交（FR-13）通过"分块评估 → 结果集暂存 → 单短事务批量 upsert"实现，评估计算（LLM 调用）永远在事务外。`sqlite-vec` 虚拟表用原始 DDL 创建并排除于 `drizzle-kit push`。

### AD-13 — 通知幂等与免打扰的唯一判据

- **Binds:** FR-25, FR-26, FR-14；pipeline 通知阶段
- **Prevents:** "首次达标才推"不可推导（upsert 抹掉评分历史）、Backfill 重评导致历史已推情报重推、免打扰期恢复后补推
- **Rule:** `notifications(item_id, role_id)` 唯一约束，是"已推"的唯一判据；通知阶段只处理 `origin=realtime` 的新评估，发送条件 = 本次 `score ≥ 4` ∧ 无对应 sent 行 ∧ 幕僚仍活跃 ∧ 不在免打扰窗口；发送成功或免打扰静默都写 sent 行（`origin` 区分 `pushed | dnd`）——免打扰**不补推**由"静默即记账"保证；`origin=backfill` 的评估一律不触发发送（FR-14），也不写 sent 行（角标照常计数）。免打扰窗口存于 `preferences`，按 `LOCAL_TZ` 折算。

### AD-14 — 原始条目与情报分离，聚合身份稳定

- **Binds:** FR-19, FR-20；pipeline 抓取/聚合阶段、schema
- **Prevents:** 一表两义（原始条目 vs 聚合产物）导致的两种合规 schema；重聚合时情报身份漂移（已读/收藏/已推全部失锚）
- **Rule:** `raw_entries` 是抓取产物（`url_hash` UK、source FK、`item_id` 可空）；聚合阶段经 embedding 相似度（AD-7 计量）把 raw_entries 归并为 `items`，成员关系记于 `item_sources(item_id, raw_entry_id)`；**新来源并入已有情报不换 item id**（已读/收藏/已推锚点稳定）；canonical 来源 = 发布时间最早的成员，情报标题/正文取 canonical，仅 canonical 变化时重算 `items.embedding`（**2048 维，智谱 embedding-3**——换供应商需迁移，见 Deferred）；未匹配任何情报的 raw_entries 1:1 生成新 item。误聚合的拆分操作 v1 不提供。

### AD-15 — 变更可见性：轮询通道

- **Binds:** FR-3；command 模块
- **Prevents:** Web 与 worker 各选可见性机制（SSE/长轮询/无）导致行为分裂
- **Rule:** 指挥台对 DB 变更的感知统一走 command 模块的**轻量计数轮询端点**（各战区角标数 + 顶栏警示数，间隔 30 秒 `[ASSUMPTION]`）；WAL 读者天然看到已提交数据，无需推送通道。战区内已读标记 `read_state(item_id, role_id)` 唯一约束——已读按战区（幕僚）维度（FR-3）。升级 SSE 列入 Deferred。

### AD-16 — 供应商与预算的架构定档

- **Binds:** FR-23、PRD §7"预算数字与模型选型在架构阶段定死"
- **Prevents:** 首个 epic 各自试模型，schema（embedding 维度）与成本模型分裂
- **Rule:** 默认 LLM = `deepseek-chat`（OpenAI-compatible 端点）；默认 embedding = 智谱 `embedding-3`，**2048 维**写入 schema；日预算 `LLM_DAILY_TOKEN_BUDGET` 默认 1,000,000 tokens/日（DeepSeek-chat 价位折算约 ¥30~60/月，落在 PRD ¥50~200 区间并留 Backfill 余量）；以上均 env 可覆盖（见 Conventions），改默认值 = 改本 AD。

### AD-17 — 旧档准入：发现即旧的内容不产生信号（AIHOT 采纳）

- **Binds:** FR-18, FR-25, FR-3；pipeline 抓取/清洗阶段
- **Prevents:** 首次导入历史源（RSS 存量可回溯数月）淹没幕僚评估与预算；旧文顶角标制造虚假"今天没有漏"
- **Rule:** 原始条目**发现时距其发布时间 > 48 小时** → 直接按原文时间归档（`archived_on_arrival`）：不评估、不进角标、不触发推送、不参与聚合召回的活跃窗口。新源首导入只收新身份，历史存量不回灌评估。48 小时为常量（后续需要再 env 化）。

### AD-18 — 架构测试：把约定变成可执行断言（AIHOT 采纳）

- **Binds:** AD-2, AD-5, AD-6, AD-11, Conventions；CI（`just spec`）
- **Prevents:** 约定只靠评审记忆——下个 builder 无意间绕过边界，漂移到不可逆
- **Rule:** `tests/architecture.test.ts` 五断言进 CI：① Web（command/roles/sources 模块）不得 import pipeline 内部；② AD-5 表域写者（正则扫 INSERT/UPDATE/DELETE 按表比对归属）；③ URL 归一化只出现在 shared/db；④ env 双向闭环（代码读的每个变量在 `.env.example`，模板列的每个变量有代码读）；⑤ `jobs.type` 闭合枚举（新类型必须同步枚举与测试）。断言消息写"为什么"（哪条 AD、防什么事故）。

## Consistency Conventions

| Concern | Convention |
| --- | --- |
| Naming | 表/列 snake_case；TS 标识符 camelCase；模块名单数小写；job 类型 `pipeline.<stage>.<verb>`（闭合枚举，AD-11） |
| Data & formats | 主键 ULID（ulidx）；时间 ISO-8601 UTC 存储、本地语义经 `LOCAL_TZ`（默认 Asia/Shanghai）折算；预算以 token 计数（usage_log 台账）；API 错误信封 `{ code, message, detail? }`；评估分数 1~5 整数 |
| State & cross-cutting | 一切可变状态在 SQLite（WAL，AD-12）；env 只放凭证/端点/预算；**布尔 env 只认字符串 `true`（其余一律当关——安全阀语义，AIHOT 采纳）**；结构化日志 JSON 行含 `module/stage/jobId/itemId`；无用户体系，单管理员 token 经 env `ADMIN_TOKEN` 保护写接口 |
| Env（State truth 登记） | `DATABASE_PATH`、`LLM_BASE_URL/LLM_API_KEY/LLM_MODEL(默认 deepseek-chat)`、`EMBEDDING_BASE_URL/EMBEDDING_API_KEY/EMBEDDING_MODEL(默认 embedding-3)`、`LLM_DAILY_TOKEN_BUDGET(默认 1000000)`、`LOCAL_TZ(默认 Asia/Shanghai)`、`VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY`、`ADMIN_TOKEN`、`FETCH_INTERVAL_MIN`——首个落地代码的 PR 须同步登记进 AGENTS.md State truth；`.env.example` 与代码读值**双向闭环**由架构测试断言（AD-18④） |

## Stack

| Name | Version |
| --- | --- |
| Node.js | 22 LTS+（AI SDK 7 要求） |
| TypeScript | 7.0.2 |
| Next.js（App Router，单应用） | 16.4.6 |
| Drizzle ORM | 0.45.4 |
| better-sqlite3（捆绑 SQLite 3.54.1） | 13.2.0 |
| sqlite-vec（原始 DDL，排除于 drizzle-kit push） | 0.1.x |
| ai（Vercel AI SDK） | 7.0.179 |
| @ai-sdk/openai-compatible（3.x 线配 ai v7） | 3.0.94 |
| Zod | 4.x |
| ulidx（ULID） | 2.4.1 |
| rss-parser（2023-04 起停更但可用；备选 @rowanmanning/feed-parser） | 3.13.0 |
| @mozilla/readability | 0.6.0 |
| web-push | 4.0.0 |
| node-cron（worker 内调度） | 4.x |
| Docker Compose（app + worker 双服务） | v2 |
| shadcn/ui + Tailwind（UI 系统，UX Foundation 定档——Deferred 项闭合） | latest（2026-11） |

## Structural Seed

```mermaid
flowchart LR
  subgraph host1["docker: app 服务（Next.js server）"]
    command[command 模块<br/>战区/角标/卡片/偏好<br/>jobs INSERT + 轮询]
    roles[roles 模块<br/>幕僚工厂/白盒]
    sources_ui[sources 模块<br/>订阅配置]
  end
  subgraph host2["docker: worker 服务（同镜像，entry=worker）"]
    sched[node-cron 扫描 + job 领取]
    stages[pipeline 阶段链<br/>抓取→清洗→去重→聚合→粗筛→评估→通知]
  end
  db[(SQLite WAL<br/>jobs/items/evaluations/roles/<br/>notifications/usage_log/…)]
  db -. 领取 .-> sched
  command & roles & sources_ui --> db
  sched --> stages --> db
  stages --> ports[ports: LLM/embedding/fetch/push<br/>含 usage 计量]
  ports --> ext[DeepSeek · 智谱 embedding-3 · 站点 · Web Push]
```

```mermaid
erDiagram
  SOURCES ||--o{ RAW_ENTRIES : "产出"
  RAW_ENTRIES }o--o{ ITEMS : "item_sources 归并"
  ITEMS ||--o{ EVALUATIONS : "幕僚×情报 upsert"
  ITEMS ||--o{ READ_STATE : "按战区已读"
  ITEMS ||--o{ FAVORITES : "灵感库"
  ITEMS ||--o{ NOTIFICATIONS : "sent 判据"
  ROLES ||--o{ EVALUATIONS : ""
  ROLES ||--o{ READ_STATE : ""
  RAW_ENTRIES {
    text id PK
    text url_hash UK "sha256 规范化URL"
    text source_id FK
    text item_id FK "聚合后回填"
  }
  ITEMS {
    text id PK "ULID·聚合身份稳定"
    text title "canonical"
    text body_clean "canonical"
    vector embedding "2048d 智谱embedding-3"
  }
  EVALUATIONS {
    text item_id FK
    text role_id FK
    int score "1~5"
    text action_note "≤40字"
    text origin "realtime|backfill"
  }
  NOTIFICATIONS {
    text item_id FK
    text role_id FK
    text origin "pushed|dnd"
  }
```

```text
{root}/
  src/modules/{command,roles,pipeline,sources}/
  src/shared/{db,ports,platform}/
  worker.ts            # worker 服务入口（node-cron + job 循环）
  docker-compose.yml   # app + worker 共享 SQLite 卷
  justfile             # setup/dev/up/spec（首个 epic 落地时接线）
```

## Capability → Architecture Map

| Capability / Area | Lives in | Governed by |
| --- | --- | --- |
| FR-1~4 战区导航/角标/热键 | command + roles | AD-5, AD-9, AD-15（角标轮询）；paradigm（Web 读多写少） |
| FR-5~7 卡片/快捷操作/降噪直通 | command | AD-5, AD-10 |
| FR-8~11 幕僚工厂/白盒/归档 | roles | AD-9（归档竞态亦见 AD-13） |
| FR-12~14 Backfill | pipeline（`evaluate.backfill` job） | AD-1, AD-2, AD-4(origin), AD-11, AD-12, AD-13 |
| FR-15 源订阅 CRUD | sources | AD-5（sources 纯配置） |
| FR-16 源健康度/顶栏警示 | `source_health` 表 + command 轮询 | AD-5（pipeline 写）, AD-15 |
| FR-17 抓取纪律/robots | fetcher port | AD-8, AD-11 |
| FR-18 定时抓取 | `fetch.tick` job + node-cron | AD-1, AD-11, AD-17（旧档准入） |
| FR-19 URL 去重 | `raw_entries.url_hash` | AD-6 |
| FR-20 事件聚合 | pipeline 聚合阶段 + sqlite-vec | AD-12(vec DDL), AD-14 |
| FR-21~24 评估流水线/预算/注入防御 | pipeline 评估组装器 + ports | AD-3, AD-4, AD-7, AD-10, AD-16 |
| FR-25~26 推送/免打扰 | pipeline 通知阶段 + push port | AD-3, AD-13 |
| §7 可靠性（重启恢复） | 全流水线 | AD-1, AD-11（租约回收） |
| §7 保留策略（90 天正文） | `retention.sweep` job | AD-5（pipeline 写 items）, AD-11 |
| §7 成本/隐私 | usage_log + env | AD-7, AD-16, Conventions |

## Deferred

- **UI 组件库与视觉**（shadcn/ui 等）——UX 流程后由首个前端 epic 决定，不影响模块边界。
- **embedding 供应商迁移**——2048 维已入 schema（AD-14/16）；若换 OpenAI text-embedding-3-small（1536 维）需整列重算迁移，触发条件：智谱服务质量或价格劣化。
- **事件聚合相似度阈值**——需真实数据调参，属实现调优非结构决策。
- **误聚合拆分操作**——v2；聚合身份稳定性（AD-14）已保证拆分可安全实施。
- **RSSHub 自托管**——仅当出现"必须中文生态源"需求时启用（PRD v2 项），作为额外 fetcher 适配器接入 AD-3 端口。
- **SSE 升级**——轮询（AD-15）满足单用户场景；触发条件：轮询间隔需求 <10 秒。
- **移动端/PWA、多推送渠道**——PRD v2；push port 已预留多实现位。
- **备份策略**（SQLite 文件备份周期/方式）——运维细节，部署 epic 决定；AGENTS.md Gotchas 待补充。
- **测试策略与 CI 细节**——由 `just spec` 演进承载，AGENTS.md 已有三文件同步规则；架构测试五断言（AD-18）是其中第一个落地的门。
- **自适应抓取频率**（AIHOT `adaptIntervals` 形状：近 7 天篇/天 → 目标间隔 1440/(perDay×3)，夹 [15min, 180min]）——v1 固定间隔（FR-17/18），真实数据跑起来后再评估引入。
- **提示词 include 复用 + 缺值抛错**（AIHOT 模板引擎）——幕僚 prompt v1 为单一模板不值得 include；参谋长模板复杂化后再引入。
- **战区热度/角标趋势**——若做，抄 AIHOT 形状：独立参与者去重 + 24h 指数半衰 + 剔除 ≥90 分钟未成功的源（参考 docs/reference/aihot-distillation.md §2.7），不按条目数。
- **确认不引入（AIHOT 有而 octopus 不取）**：MCP/公开 API/RSS 出口、模块系统（modules/）、在线迁移白名单、X 分片——单用户私有系统无第二消费者，四模块边界用架构测试守即可。
