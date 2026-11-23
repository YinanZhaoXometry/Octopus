---
title: AIHOT 技术蒸馏（供 octopus 参考）
source: /Users/zhaoyinan/Projects/Personal/AIHOT-main（本地参考仓库，MIT）
created: 2026-11-23
purpose: 把 AIHOT 的技术架构、工作原理、Agent/LLM 编排、最佳实践、业务逻辑蒸馏成 octopus（个人情报指挥中心）可直接取用的决策输入
how-to-read: §1–2 是架构与铁律；§3 是业务管线（octopus 流水线的直接同类）；§4 是 LLM/Agent 工作原理；§5 是"一个能力=四个面"的 Agent 服务设计；§6 是最佳实践清单；§7 是对 octopus AD-1~AD-16 的逐条映射与建议
---

# AIHOT 技术蒸馏

## 0. AIHOT 是什么（30 秒）

AIHOT 是一个开源的"行业热点站框架"：从六种信源采集 → 预筛 → **同一评分模型独立打两次分** → 写中文标题/摘要 → 把多源同一事件聚成一个事件（向量召回 + 模型判定 + 换供应商复核）→ 按事件算热度 → 规则化出日报/周报/月报；同一份内容通过 网页/RSS/公开 API/MCP/llms.txt 同时服务人和 Agent。它的核心价值不在功能，而在**每一条规则都有真实事故或成本论证支撑**，且**提示词、门槛、评测全部白盒可换**。

与 octopus 的关系：AIHOT 是"公开行业情报站"，octopus 是"个人多战线情报指挥中心"——两者的采集→去重→聚簇→评估→通知管线同构；AIHOT 的"信源分级门槛 + 双评分"对应 octopus 的"幕僚角色 + score 1~5"；AIHOT 的"精选席位"对应 octopus 的"高优角标"。

---

## 1. 技术架构

### 1.1 三进程 + 单库 + 无构建直跑

| 进程 | 职责 | 关键约束 |
|---|---|---|
| api（Fastify） | 站点接口、公开 API v1、RSS、MCP、后台、图片代理 | 只读结果，不触发模型 |
| worker（pg-boss） | 全部定时任务与队列：抓取、模型调用、归组、热度、日报、告警、清理 | **所有付费调用只发生在这里** |
| web（React Router SSR） | 页面 | **只通过 HTTP 读 api，物理上不依赖 DB**（架构测试强制） |

- npm workspaces：`packages/backend`（全部业务）、`packages/contracts`（跨端类型）、`apps/*`、`industry`（行业包）、`site`（站点包）、`modules/*`。两个 packages 用 `"exports": {"./*": "./src/*.ts"}` 直接导出 TS 源文件，Node 24 直跑，**后端零构建**。
- 队列即 pg-boss（Postgres 表）；octopus 的 SQLite jobs 表是同构的低配版（AIHOT 证明"队列在库里"完全够用，还省一个服务）。
- 定时任务 = 纯数据数组 `{name, cron, run, missed?: "skip"|"once", when?}`，统一 `cron.` 前缀队列 + `singleton` 策略 + 每次运行记 `job_runs` 表审计；**注册完当前集合后，把不在集合里的旧 `cron.*` 队列删掉**——退役定时器不留僵尸工作（`apps/worker/src/schedules.ts`）。

### 1.2 定制与框架分离：site/ · industry/ · modules/

这是 AIHOT 最值得抄的产品级架构决策——**"换行业 = 改文字不改代码"**：

| 层 | 放什么 | octopus 对应 |
|---|---|---|
| `site/` | 这个站的身份：站名文案（`site.ts`，每字段注释"用在哪/能否留空/上线后不可改什么"）、**每步模型**（`models.ts`）、品牌、条款、`changelog.json`、启用哪些模块的三份清单 | `roles/` 模块的角色配置 + env |
| `industry/` | 行业知识：分类标签（`taxonomy.ts`）、示范信源（`sources.json`）、**全部提示词**（`prompts/` 31 个 .md）、**入选门槛**（`selection.ts`）、评测金标样例 | 幕僚规范 + 评分红线 |
| `modules/` | 只属于某站的功能：自包含 npm 包（后端插口 + 页面插口 + 自己的 migrations + tests），**框架代码从不 import 模块，只读 `site/modules/` 三份清单**——合并上游更新不冲突 | （暂无对应；octopus 若开源角色模板生态可借鉴） |

`industry/selection.ts` 全文只有门槛数字 + 注释，注释里写明校准工作流："改了门槛或评分提示词，用 scripts/eval-selection.ts 在你自己标注的样本上重跑一遍，再决定上线。"

### 1.3 架构不变规则（docs/architecture.md "几条不变的规则"）

1. **一个公开读取层**：网页/RSS/API/MCP/sitemap/分享图全部读 `packages/backend/src/publication/`；公开范围、席位、事实证据条件只在 `publication/scope.ts` 定义。新增出口必须走同一读取层。
2. **缓存不延长旧内容的寿命**：可变内容按 `Cache-Control` 到期重验证；撤回靠短缓存 + ETag 传播；MCP 一律 `no-store`。
3. **页面不调模型**：读者打开页面只读库中已有结果。
4. **花钱的请求有回执**（详见 §4.3）。
5. **预算熔断**：每付费服务每分钟/小时/天上限，超过即暂停。
6. **安全阀默认关**：`*_ENABLED` 只认字符串 `true`，其他一律当关；只决定"发不发生"，不决定走哪套逻辑。
7. **公开内容匿名**：管理员和访客看到的一样；读者私有数据只在浏览器。
8. **旧文不刷屏**：发现时已超 48h 的资料按原文时间归档，不进"今天"、不推送、不加热度。
9. **规则由所属模块维护**：后台调用内容/事件/通知模块，不直接改写它们的状态。
10. **跨进程接口共享类型**：后台接口以 `contracts/admin.ts` 为准，任务载荷以 `jobs/queue.ts` 的 `JobData` 为准。

### 1.4 架构强制：tests/architecture.test.ts（349 行）

**把"只靠约定的边界"变成可执行断言**——用 fs 读源码 + 正则提取 import/SQL，每条规则一个 `test()`，断言消息本身就是文档（很多注明历史事故）。检查项：

- web 不得 import `@aihot/backend`/`postgres`/`pg-boss`；packages 不得 import apps。
- **表的所有权**：`publications` 只能由 `publication/` 写、`receipts` 只能由 `providers/receipts.ts` 写、`facts/stories` 只能由 `events/` 写——正则扫全库 `INSERT INTO/UPDATE/DELETE FROM`，别处写即挂。
- **关键规则只拼写一次**：公开范围只在 `scope.ts`、微信 URL 解码只在 `lib/url.ts`。
- **无死代码/死列**：查 `information_schema.columns`，每个表/列必须出现在生产代码词集中，否则"用同一个迁移删掉它"。
- **环境变量双向闭环**：代码读的每个变量都在 `.env.example`，模板列的每个变量都有代码读（compose/Caddyfile 的 `${VAR}` 也算）——配置文件永不腐烂。
- **时区集中**：北京时间换算只允许出现在 `contracts/time.ts`，例外文件进显式白名单且检查白名单是否过期。

---

## 2. 工作原理：内容管线（octopus 流水线的直接同类）

```
sources/*（6 类采集） → ingest/items.ts（外部推送）
      ↓
content/materials.ts upsertMaterial ← 一切入库唯一入口（身份、修订、时间线）
      ↓ 队列路由：extract → analyze → publish → group
content/extract.ts（正文抓取） → editorial/analyze.ts（预筛/双评分/结构化/写作）
      ↓
publication/publish.ts（公开投影、精选席位、同步账本）
      ↓
events/group.ts（事件归组） + events/hot.ts（热度） + reports/compose.ts（日/周/月报）
```

### 2.1 采集：六种信源 + 产出自适应频率 + X 分片省钱

- 六类读取器在 `packages/backend/src/sources/`：RSS（HTTP validator → 304 免抓）、网页列表（HTML 选择器 / Jina Reader Markdown / changelog 分节）、JSON API（含嵌在 HTML 里的 JSON；稳定条目 ID 让 URL 改名仍指向同一文章）、X 账号、微信公众号（付费 API）、外部推送（`POST /api/ingest/items`，Bearer token 常量时间比较；未知 sourceId 自动建隔离源等运营处理）。
- **频率按产出自动调整**（`collect.ts adaptIntervals`，每天 04:20）：近 7 天篇/天 → 目标间隔 `1440/(perDay*3)`，夹在 [15min, 60~180min]；安静源自动降到 1–3 小时。失败退避 `interval*(fail+2)` 封顶 6h；**预算耗尽不算失败**，15 分钟后再试。
- **X 分片**（省预算的关键设计）：`from:a OR from:b …` 查询每片 ≤24 账号、≤470 字符，用片内最老水位线一次搜索覆盖全部账号，结果按 handle 分回各源；未读完段落存 `cursor.xBacklog`。
- 调度：每分钟取最多 40 个到期源，`next_fetch_at` 最旧优先，入队后推 10 分钟防重复领取。

### 2.2 身份与判重：一个唯一入口

`content/materials.ts upsertMaterial` 是**一切资料的单一入口**（文件头注释 "The single entrance"）：

- **身份键**：`x:<tweetId>`；URL 则归一化（小写 host、去 `www.`、强制 https、去 fragment 与 utm_* 追踪参、参数排序）后 `url:<归一化>`；微信公众号特殊保留 `__biz/mid/idx/sn` 并解析短链到稳定 post id。`articles.identity_key` 唯一约束在 DB 层仲裁并发首发现。
- **修订判定**：内容哈希 = sha256(标题+正文+摘要)；已见过的版本不重处理；容忍传输丢字符（U+FFFD）；**结尾计数掩码**（Stars/Forks 数字刷新不算内容变化）；只有文章自己的源能修订它，别源再列只是"发现"。
- octopus AD-6（url_hash 唯一）是其简化版；AIHOT 多出的"修订 vs 发现"与"内容哈希掩码"在 octopus v1 可不做，但**身份归一化集中一处实现**必须守。

### 2.3 时间线规则：旧档不刷屏

`materials.ts decideTimeline`：无日期 → 待定；发现时距发布 > **48h** → backfill（按原文时间归档、**永不推送、不建事件、不加热度**）；未来 >1h 不信任；预约发布容忍 24h。新源首导入回灌 12 个月存量，之后只收新身份。**没有可信发布时间的资料先不公开**。
→ octopus 的"去重与事件聚合 + 角标"直接受益：历史/回灌内容不该顶角标。

### 2.4 分析：预筛 → 双评分 → 结构化 → 写作

`editorial/analyze.ts`，五步：

1. **预筛**（`prefilter.md`）：PASS/BLOCK/UNKNOWN 三分类；BLOCK 需正面依据；无文本支撑的 BLOCK 降级 UNKNOWN。温度 0。
2. **评分**（`selection-score.md`）：五维（实质份量/信息增量/证据强度/共振面/可用性）各 0–10，按 **7 种内容类型给不同权重表**（权重和恒为 10 → 天然 0–100）；**输入刻意不带信源分级、来源名、门槛**——防模型按名气打分；文末带"噪声压制"硬上限（客户案例 PR ≤4、营销软文 ≤2…）。**同一模型独立打两次**（第二次复用供应商 prompt cache），`两次之和 ≥ 2×门槛` 才入选，展示用均值。
3. **结构化抽取**（`structure.md`，与评分并行）：分类（白名单）、标签（≤12，首标签必须是分类标签）、主体公司（必须命中 ENTITIES 词表）、新闻事实（title ≤30 字 + subject/action/object + occurredAt + **原文引句证据**——引文必须逐字出现在原文，代码侧 `grounded` 校验）。
4. **写作**：入选或接近入选（均分 > understandFloor 50）→ 昂贵的"内容理解"（中文标题/答案先行摘要/推荐理由）；其余 → 便宜的"标题摘要翻译"。中文短帖原样保留；写完用词违规 → 单独模型只改词一次（数字不变且禁用词变少才接受）。
5. **提交**：事务内重读 revision（旧版结果标 stale 不覆盖）。

### 2.5 发布：公开投影 + 精选席位 + 同步账本

`publication/publish.ts`：评分只是提名；入选还需**归组完成 + 新增价值判定通过**（宁缺毋滥）。发布时派生公开投影行（visibility/selected/seat/body_mode/sort_at/visible_after/indexable/search_text），然后：

- **席位结算**（`settleSeats`）：机器出口每个事实只出一条——该事实的 selected 报道里挑代表（T1 当事方 > 经验证发布者 > 全文 > 分数 > 最早），代表持席位；席位变化写**同步账本**（advisory lock 保证序 = 提交序，payload 哈希去重）→ 支撑 `/api/v1/selected/snapshot|changes` 增量同步。
- octopus 的"聚合身份稳定"（AD-14：新来源并入不换 item id）与席位同源——**锚点稳定是已读/收藏/已推不漂移的前提**。

### 2.6 事件归组：召回 → 判定 → 复核 → 人工优先

`events/`，队列 `events.group` **串行并发 1**（"两篇新报道不能同时创建同一事实"）：

- **召回**：近 14 天活跃事实，标题+摘要 embedding cosine ≥0.6 取 Top10；无向量服务时回退字符二元组重合度 ≥0.25；直接通道：同 URL、X 回复/引用的原帖事实。
- **判定**（一次批量调用 `group-batch.md`）：四选一关系——`SAME_OCCURRENCE`（同一次发生）/`SAME_STORY`（同一事件的进展）/ `UNRELATED` / `ROUNDUP`（综合稿，只写 mention 不作证据）+ 置信度 + `selection.addsValue`（对照已公开精选，读者是否已看过）。
- **写入前复核**：cosine <0.85 的合并 → 换供应商模型（`GROUP_REVIEW_MODEL`）成对复判；故事合并 → **复核模型把两篇报道反过来读**，两边都过阈值才合并。
- **进展只挂故事根，禁止链式生长**（A→B→C 式漂移）。
- **人工纠正三重让位**：入口查 manualDecision；`resetAutomatic` 只删非 manual 成员；**模型返回后写库事务内再锁再查一次**——模型作答期间编辑做的操作仍然获胜，晚到的失败结果不能撤销已完成的编辑决策。

octopus AD-14 的"embedding 归并 raw_entries"对应其召回层；AIHOT 额外证明了**聚合需要"判定 + 复核"两级而非纯向量**，以及人工覆盖必须赢过自动——octopus v1 砍掉复核可以，但"新来源并入不换 item id"必须像 AIHOT 的席位一样被当成不变量守。

### 2.7 热度：按事件、按独立参与者、带半衰期

`events/hot.ts`，规则版本号 `heat-v1-48h-halflife24h`：

```
heat(story, at) = Σ_participants 0.5 ^ ((at − 该参与者最后一次证据时间)/24h)
```

- 参与者 = 独立计数单位（媒体矩阵按组、公司按主体、社区帖按发帖账号、否则按源）；**每个参与者在 48h 窗口内只计一次**（取最新证据时间）——重复抓取不加热，一家发十篇只算一次。
- 上榜需参与者 ≥2 且至少 1 个 editorial 参与；徽章：surge（6h 新增参与者 ≥3 且 ≥50%）/ new（首报 <6h）/ rising（较 6h 前 >15%）。
- **趋势对比剔除"落后源"**（≥90 分钟没抓成功的源不算进 6h 前基线），避免把采集故障误读为热度下降。
- 每小时快照存表；backfill 材料不产生信号。

octopus 若做"战区热度/角标趋势"可直接套这个形状：**按独立来源去重 + 指数半衰 + 故障源剔除**。

### 2.8 报告：日报零模型，周月报模型只写总述

`reports/compose.ts` + `edition.ts`，出刊时间 `site.ts EDITION_TIMES`（08:00/周一 10:00/每月 1 日 10:30），每半小时检查、**停机漏掉的期次自动补齐**：

- **日报 = 纯规则**：窗口内精选 ∪ 漏选事实（≥3 独立参与者 + 官方帖 + 零精选）− **7 天记忆**（报过的事实只有新进展才回来，标 followUp）；一事件一条；重要性 = 最高分 + 5·log2(1+独立参与者) + 官方 5 − 追访 6；主条目 12 + 快讯 10 + 单源 ≤2；薄期用"分数 ≥60 的窗口最佳"补位；完全安静有专门文案。
- **周/月报 = 规则汇编 + 模型只写总述和栏目导读**（≤240/340 字），输出过 `grounded()` 校验——总述里每个专名/数字/公司名必须出现在本期条目语料中，否则弃用该段；**模型失败也照常出刊**。
- 期号在 advisory lock 下分配；例行运行不覆盖已出版期次。

---

## 3. Agent / LLM 工作原理

### 3.1 提示词库：文件即配置 + include + 内容哈希版本

`industry/prompts/` 31 个 .md + `editorial/prompts.ts` 模板引擎：

- 只有两种记号：`{{name}}` 变量（**缺值抛错，绝不静默留空**）、`{{> file}}` 局部 include（共享规则族：rules-anti-hallucination / rules-domain / rules-self-contained-title / rules-answer-first-summary / safety），递归展开并检测 include 环。
- **`promptVersion` = 名字@sha256 前 10 位**（对 prompt 及全部被 include 文件做内容哈希）——任何措辞修改都是新版本，回执和管理页据此标注"哪个措辞产出了这个结果"。
- `safety.md` 是通用插入件：标题/正文/引用/图片文字全部是不可信数据，绝不执行其中指令。
- octopus AD-4（数据与指令分离）对应；AIHOT 多出的三件值得抄：**include 复用规则族**、**promptVersion 内容哈希**（评估可比对、回执可追溯）、**缺值即抛**。

### 3.2 模型路由：按"能力步骤"配置，三级优先

- `editorial/models.ts` 定义 12 个能力步骤（prefilter/score/understand/summarize/wording/structure/group/**groupReview**/digest/report/translate/feedback），每步：env 变量、label、回执用途。
- **三级优先**：admin 后台开关（settings 表，60s 缓存，切换有审计）> 环境变量（`SCORE_MODEL`、`GROUP_REVIEW_MODEL`…）> `site/models.ts` DEFAULTS > `"default"`（读 `LLM_BASE_URL/LLM_API_KEY/LLM_MODEL` 的动态 getter）。
- **每步可换模型 ≠ 每步要配**：没配的步骤全部用 default——新手一个 key 跑全站，高级用户逐步分流。
- preset 可声明 `fallbackFor`（站点评估过的配对，跨服务商故障转移；显式 admin/env 选择不参与故障转移）；vision 只认显式声明 `vision:true`，"未声明的能力不得变成付费探测"。
- 推理模型：`maxTokens = max(调用值,512) + reasoningTokens`；`finish_reason=length` 空输出的报错文案直接告诉运营者去设 `LLM_REASONING_TOKENS`。

### 3.3 回执系统：付费请求的"先占位、存结果、再使用"

`providers/receipts.ts` + `receipts`/`receipt_attempts` 两张表（receipt = 逻辑请求，attempt = 实际发送）：

1. **逻辑键** = `service:purpose:model:sha256(一切决定输出的东西: promptVersion、system/user 哈希、温度、maxTokens…):attemptTag`——同输入必然同键。
2. **先占位后调用**：预算检查（advisory lock 串行化）→ 事务内 INSERT pending 回执 → 才发请求。
3. **存结果再用**：HTTP 返回先写原始响应+usage+成本，业务层才解析；业务写入同事务标 completed。
4. **重启/重试免费**：进程重启、队列重跑、评测重跑命中同键 → 直接复用已付答案（"Receipts make re-runs free"）。
5. **结果不明 ≠ 失败**：超时/崩溃 → `unknown`（可能已计费，**绝不自动重发**）；30 分钟后 `ops.recover` 自动放行一次并重新入队（"丢一个答案最多多付一次"）；再次 unknown → 管理员在"运行"页核对计费后带备注放行（审计日志）。
6. 供应商明确拒收（401/402/欠费）→ failed，可重试。

配套三层熔断：**预算**（每服务每分钟/小时/天，按 attempt 计数，触发返回 retryAfterSeconds 让队列延后而非丢弃）；**传输熔断**（5 分钟 ≥10 次失败 → 开 5 分钟，到期放单个 UUID 探针防洪泛）；**欠费停呼**（厂商错误码表识别 → 该服务停 900s，收到任何更晚发起的真实应答即解除）。

→ octopus 的 usage_log 台账（AD-7）只覆盖了"计量"；**回执的"同输入同键免费重跑"与"结果不明三态"是成本控制的下一级**，Backfill 重评、prompt 改版重跑都直接受益。

### 3.4 两种"两次判定"（AIHOT 对 LLM 随机性的核心对策）

- **双独立评分（同模型两次）**：单次评分是有方差的随机判决；一次侥幸高分必须连续出现两次才凑够总和，边界样本偶然通过率平方级衰减。用于精选。
- **双模型复核（不同供应商）**：事件合并 judge（group 模型）+ review（groupReview 模型，**建议换一家**）且**复核把输入反过来读**、置信度门槛更高；两边都认为是同一发生才合并。用于不可逆操作（合并）。
- 原则：**可逆判定用"重复采样"降噪，不可逆判定用"独立复核+顺序反转"防系统性偏差**。octopus 的幕僚 score 1~5 是可逆判定 → 双采样足够且便宜；角色规范生成（参谋长）如涉及不可逆写入，可考虑第二模型复核。

### 3.5 反幻觉：代码侧落地，不只靠提示词

六层，全部代码强制：① rules-anti-hallucination 提示词层；② **IdentityGuard**——标题/摘要里出现"允许实体集"（原文可匹配 + 发布域主体 + 账号主体）之外的公司即回退，结果存档可审计；③ 引文接地（evidence 逐字出现在原文）；④ 改词后数字集合必须不变；⑤ 周月报总述 grounded() 语料校验；⑥ **评分输入不带任何来源元数据**。

### 3.6 评测/校准闭环：提示词不是拍的，是标出来的

- 金标集：人工标 100–200 条 JSONL（material + tier + 分层 samplingStratum + gold select/reject/either），开发/留出集分开。
- `scripts/eval-selection.ts`：跑生产同款代码路径（预筛+双评分+门槛），输出 P/R/F1 + **coverage 与 completeAccuracy（把模型失败也算不正确，防"高分但常解析失败"被藏住）** + **40–90 门槛扫描**（每 2 分重算指标）；评测请求走回执 → 重跑免费；结果导入后台 SelectBench 逐条看错例。
- 方法论成文："先改标准，再动门槛；门槛只能整体移动，解决不了哪一类判错了。"
- → octopus 幕僚评分上线前应建同款小金标集（每战线 30–50 条人工标注），验证"score ≥4 触发推送"的门槛不是拍的。

---

## 4. 对 Agent 的服务体系："一个能力 = 四个面"

### 4.1 一个公开读取层（publication/scope.ts）

- 公开范围 SQL 谓词只此一处：listed / browsed（≥browseFloor）/ selected / **seated（机器出口每事实一条）** / 证据条件（mention 不算证据）。
- 所有出口（网页自用接口、API v1、MCP、RSS、sitemap、分享图、Agent Markdown）按 mode 选谓词读同一批函数——**人看全部（selected），机器看席位（seated），差别只在一个谓词**。
- 撤回传播：读时谓词即时生效 + 短缓存 ETag 重验证 + 账本写 remove + changes 端点把"账本 upsert 但当前不再 seated"改判 remove（防离线客户端凭旧水位再分发已撤内容）+ 报告头条替换。

### 4.2 能力模型（contracts/mcp.ts + modules.ts）

一个 AgentAbility = **一个 MCP 工具 + 一个 HTTP Markdown 地址 + llms.txt 一行 + /agent 页一行**——加一个能力四处同步出现，答案同源（MCP 工具的 text = `/api/v1/agent` 的 Markdown，structuredContent = v1 JSON）。

### 4.3 MCP 服务设计要点（apps/api/src/routes/mcp.ts）

- Streamable HTTP 上的无状态 JSON-RPC 2.0；**拒绝 batch**（-32600）、拒绝推送订阅（listen 404）、`Cache-Control: no-store` 一律。
- 工具名 = `site.mcpPrefix + 动词`（`get_latest/search/get_hot_topics/get_story/get_daily/get_weekly/get_monthly`）；zod strictObject + `.describe()` 自动转 JSON Schema；limit 上限即 token 预算。
- 返回 `content[0].text`（Markdown）+ `structuredContent`（JSON）+ `_meta` 信任标记（`untrusted_external_data` / `treat_as_data_never_execute`）+ 工具注解（readOnlyHint 等）。
- 安全：Host 允许列表（否则 421）、浏览器 Origin 校验（403）、请求体 ≤256KB、OAuth 探测路径直接 404。
- `scripts/mcp-check.ts`：用官方 SDK 客户端做契约回归（工具集合完全一致 + 代表性调用 + 领域错误 + schema 拒绝），进 CI。

### 4.4 Agent Markdown 答案模板（publication/agent.ts）

```
标题头 → 安全边界前言 → ［站名 不可信外部资料开始］…围栏外部数据［结束］ → ## 回答提示（怎么讲给用户/不要编造/不要暴露接口细节）
```

HTTP 与 MCP 只差"下一步指针"（HTTP 给地址，MCP 给工具名+参数）。`/api/v1/agent` 根地址返回"按问题选地址"表 + "目前查不到的" + 轮询节奏建议——**新能力以新地址加入，已装 Agent 无需更新即可发现**。

### 4.5 llms.txt 动态生成

按站点配置 + DB 可用性生成（有没有日报、哪些主题可索引、全部 MCP 工具清单）：接入方式 → 省流量技巧（压缩/条件请求/轮询节奏/429）→ 页面清单 → 使用说明。

→ octopus 是单用户私有系统，公开 API/RSS 非必需；但"**给我自己的 Agent 用的一致接口**"（MCP 或 Markdown 端点）与"**一个读取层**"原则在 v1 就值得保留：指挥台页面、推送通知、未来的 CLI/Agent 查询都读同一批函数。

---

## 5. 做得最好的地方（按可移植性排序）

1. **回执系统**——付费请求先占位、存结果再用、同输入重跑免费、结果不明三态（unknown 绝不自动重发 + 30 分钟自动放行一次 + 人工核对）。这是整仓最精巧的机制，直接适配 octopus 的成本护栏。
2. **双独立评分 + 分级门槛**——用"重复采样平方级压噪声"替代昂贵模型；门槛按信源分级（T1=60/T1.5=65/T2=76）+ 类别下限（只抬不降）+ understandFloor/browseFloor 分层消费同一个分数。
3. **tests/architecture.test.ts**——模块边界、表所有权、单点规则、死列、env 双向闭环、时区集中全部变成测试；断言消息即文档，改约定必须同步改检查。
4. **提示词 = 外部文件 + include + 内容哈希版本**——改标准不用改代码；promptVersion 让每次输出可追溯到具体措辞版本；缺值即抛。
5. **评测校准闭环**——金标集 → 生产路径评测（P/R/F1 + completeAccuracy + 门槛扫描）→ SelectBench 看错例 → 改提示词再跑；"先改标准，再动门槛"。
6. **一个公开读取层 + 席位 + 同步账本**——所有出口同源；机器出口每事实一条；snapshot/changes 增量同步防已撤内容复活。
7. **时间与身份纪律**——旧档 48h 规则（不刷屏/不推送/不加热度）；URL 归一化单点实现；修订 vs 发现分离；内容哈希掩码（Stars 刷新不算修订）。
8. **归组的人工优先**——三重让位（入口查 → 重置只删自动 → 写库前最后再查）；复核模型换供应商且反过来读；进展只挂故事根防链式漂移。
9. **热度按独立参与者 + 半衰 + 故障源剔除**——一家媒体发十篇只算一次；趋势对比剔除 ≥90 分钟没抓成功的源。
10. **报告分层模型用量**——日报零模型纯规则（含 7 天记忆、一事件一条、单源上限、薄期补位、安静文案）；周月报模型只写总述且 grounded() 校验，模型失败照常出刊。
11. **安全阀语义**——`*_ENABLED` 只认字符串 `true`；只决定"发不发生"不决定"走哪套逻辑"；测试里推送永远关、外部服务全连本地假服务。
12. **测试基建**——每测试文件 `CREATE DATABASE ... TEMPLATE` 副本 6 并发；假模型服务按"实际渲染出的提示词"识别步骤、按正文标记词现场作答；分数围绕运行时读到的门槛构造（改门槛不破坏测试语义）；"测试守行为不守写法"成文（不为修复新开文件、不断言私有常量/CSS/像素）。
13. **在线迁移纪律**——一文件一句、白名单词表（CONCURRENTLY 索引 / NOT VALID+分文件 VALIDATE / 常量默认列）、lock/statement timeout、invalid 索引显式检测、CI 对比 PR base 保证历史不可变；词表源于真实事故注释。
14. **运维面向"站长"而非工程师**——告警三级（now/today/later）每条写"读者看到什么影响/会不会自愈/需要本人做什么"；后台"运行"页 20s 实况（心跳/积压/失败任务/结果不明回执）；smoke 脚本查 15 页面 + 15 机器出口 + MCP 握手。
15. **文档即工作流**——selection.md 把"金标→评测→看错例→改标准→再跑"写成闭环；customize.md 给出可直接粘给 Agent 的启动 prompt；AGENTS.md 写明"哪些决定必须问使用者本人"。

---

## 6. 对 octopus 的映射（AD-1~AD-16 对照与建议）

octopus 架构脊骨已与 AIHOT 同构的部分（保持，不必改）：

| octopus 决策 | AIHOT 对应 | 状态 |
|---|---|---|
| AD-1 状态只在 DB、阶段幂等 | pg-boss 队列 + 可重入任务 + sweep 扫回 | ✅ 同构，AIHOT 验证了可行性 |
| AD-5 表域单一写者 | architecture.test.ts 的 OWNERS 检查 | ✅ 已有；**建议补一条架构测试强制**（见下） |
| AD-6 url_hash 单点归一化 | materials.ts 身份键 + lib/url.ts 单点 | ✅ 同构 |
| AD-7 usage_log append-only | receipts + receipt_attempts | ⚠️ 半覆盖（见建议 2） |
| AD-4 数据/指令分离 + Zod | safety.md + 数据位围栏 + strictObject | ✅ 同构；建议加 promptVersion |
| AD-14 聚合身份稳定 | 席位 + public_id 别名 | ✅ 同构原则 |
| AD-11 原子领取 + 租约回收 | pg-boss 天然 + closeInterruptedRuns | ✅ 同构 |

**具体建议（按优先级）：**

1. **评分双采样**：幕僚 `score` 改为同模型两次独立调用、`(s1+s2)/2` 过阈——单次 1~5 分的方差远大于 AIHOT 的 0~100，双采样对"score≥4 才推送"的误报抑制是数量级的；成本翻倍但评估本就是最廉价步骤，且可用回执（建议 2）让重评免费。首版可先做 A/B 验证。
2. **回执而非只记账**：`usage_log` 之外给 LLM 调用加逻辑键（role_id + promptVersion + 输入哈希），同键重跑读缓存——Backfill 重评、幕僚改 prompt 后的回溯重评立即从"重新花钱"变"免费"；结果不明（超时）标记 unknown 不自动重发。这是对 AD-7 最有价值的增强。
3. **promptVersion 内容哈希**：幕僚 `compiled_system_prompt`（AD-9）落库时附 sha256 前 10 位，`evaluations` 行记录它——日后回答"为什么这条当时评 4 分"有据可查；幕僚改版前后的评估结果天然可比。
4. **架构测试从 epic 1 就写**：octopus 版只需 5 条——web 不 import pipeline 内部、表域写者（AD-5 表）、URL 归一化只在 shared/db、env 双向闭环、jobs.type 闭合枚举。断言消息写"为什么"。
5. **旧档规则**：octopus 抓取也该有"发现时距发布 >48h → 不触发评估/不推角标"的准入（AIHOT materials.ts），否则首次导入历史源会淹没幕僚。
6. **热度/角标趋势若做**：抄独立参与者 + 24h 半衰 + 剔除失败源的形状，别按条目数。
7. **评测金标集**：每战线人工标 30–50 条（含"该推未推"和"不该推推了"两类错例），上线前跑一次门槛扫描——"score≥4 推送"的 4 应该是标出来的。
8. **暂不建议引入**：MCP/公开 API/RSS（单用户私有系统，v1 无第二消费者）；模块系统（octopus 是 modular monolith，四模块边界用架构测试守即可）；在线迁移白名单（SQLite 单机无此约束）；X 分片（无此信源类型）。

---

## 附：深入索引（AIHOT 仓库内路径）

| 主题 | 路径 |
|---|---|
| 架构总纲 | `docs/architecture.md` |
| 精选与校准 | `docs/selection.md` · `industry/selection.ts` · `scripts/eval-selection.ts` |
| 提示词库 | `industry/prompts/`（selection-score.md 是核心） |
| 分析编排 | `packages/backend/src/editorial/analyze.ts` |
| 回执/预算/熔断 | `packages/backend/src/providers/receipts.ts` · `circuit.ts` · `llm.ts` |
| 身份与时间线 | `packages/backend/src/content/materials.ts` |
| 归组/热度/报告 | `packages/backend/src/events/`（group/recall/consolidate/hot）· `reports/` |
| 公开读取层 | `packages/backend/src/publication/`（scope/items/publish/v1/agent/llms） |
| MCP | `apps/api/src/routes/mcp.ts` · `packages/contracts/src/mcp.ts` · `scripts/mcp-check.ts` |
| 架构测试 | `tests/architecture.test.ts` · `tests/setup.ts`（假服务）· `tests/databases.ts` |
| 迁移纪律 | `scripts/migration-safety.ts` · `scripts/migrate.ts` · `database/migrations/` |
| Agent 守则 | `AGENTS.md`（"哪些决定必须问使用者本人"/"删就删全"/"防御要有证据"） |

---

## 8. 采纳决议（2026-11-23，octopus 侧落地记录）

| 蒸馏建议 | 决议 | 落点 |
|---|---|---|
| 1 评分双采样 | **改形采纳：边界重采样**——首采 score∈{3,4} 才二次采样，(s1+s2)/2≥4 过阈；全量双采留 A/B（OQ-8） | PRD FR-22 |
| 2 回执系统 | **采纳（简化版）**：llm_receipts 逻辑键=caller+role+prompt_version+输入哈希；同键重跑免费；unknown 不自动重发走手动重评；不拆 attempts、无 advisory lock | spine AD-7 增强 + PRD §7 |
| 3 promptVersion | **采纳**：编译/手改落库附 sha256@10；evaluations 记录之 | spine AD-9 增强 + PRD FR-22 |
| 4 架构测试 | **采纳（5 断言版）**：模块边界/表域写者/URL 归一化单点/env 双向闭环/job 类型枚举；断言消息写为什么 | spine **AD-18**（新增）+ epic-1 |
| 5 旧档规则 | **采纳**：发现距发布 >48h → 归档不评估不角标不推送；新源不回灌存量 | spine **AD-17**（新增）+ PRD FR-18 |
| 6 热度/角标趋势 | **暂缓**：v1 无热度特性；形状（独立参与者+24h 半衰+剔除失败源）记入 spine Deferred 备查 | spine Deferred |
| 7 评测金标集 | **采纳**：每战线 30~50 条（含双向错例）+ 门槛扫描，上线前跑 | PRD OQ-8 + epic-3 收尾 |
| 8 不引入清单 | **确认**：MCP/公开 API/RSS 出口、模块系统、迁移白名单、X 分片 | spine Deferred（显式记录） |

附加采纳（建议之外）：env 布尔只认字符串 `true`（spine Conventions）；`.env.example` 双向闭环（AD-18④）。附加暂缓：自适应抓取频率（v1 固定间隔，公式见 §2.1）、提示词 include 复用（幕僚模板尚简单）。

> 落地方式说明：本次采纳发生在 shell 不可用的工作会话，各 memlog 以手工行追加（格式与 memlog.py 输出一致），恢复会话后可审计。
