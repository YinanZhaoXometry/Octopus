---
target: architecture-intel-command-center.md
lens: adversary（finalize_reviewers 配置镜头 2）
date: '2026-11-23'
verdict: 'NOT-READY — 11 个洞（2 blocker / 4 high / 4 medium / 1 low）'
---

# 对抗性评审 — 镜头 2（两 builder 合规 divergence 攻击）

## 0. 方法

构造两个下一级单元的独立 builder，只给它们同一份 spine（+ PRD），互不通信：

- **Builder-W**（Web 战线）：command + roles + sources-UI 的 epic 组，宿主 = docker `app` 服务。
- **Builder-P**（流水线战线）：pipeline 六阶段 + worker 调度 + ports/platform 的 epic 组，宿主 = docker `worker` 服务。

攻击构造法：对每个接缝，让两侧各自给出**能引用 AD 条文背书的合规实现**，然后对接。对接失败 = spine 有洞，需要一个新 AD 或收紧现有 AD 来封。每洞记录：两侧合规实现 → 对接失败现场 → 封洞条文建议。

## 1. 摘要

| # | 洞 | 严重度 | 责任条文 | 封法 |
| --- | --- | --- | --- | --- |
| ADV-1 | `jobs` 表写权：AD-2 与 AD-5 字面互斥 | blocker | AD-2, AD-5 | 收紧 AD-5 |
| ADV-2 | 情报身份模型二义：ITEMS 同时是原始条目又是情报 | blocker | ER + AD-4/5/6 | 新 AD |
| ADV-3 | "首次达标才推" vs upsert 抹掉前次分数；push 去重状态无表无归属 | high | AD-4 vs FR-25/14/22/23 | 收紧 AD-4 + 新表 |
| ADV-4 | job 行契约：领取原子性、僵尸 processing 行回收、幂等锁归属、类型注册表开放 | high | AD-1, AD-2 vs §7/FR-13 | 新 AD |
| ADV-5 | 双进程 SQLite 运行配置（busy_timeout 等）与长事务锁策略无主 | high | conventions vs FR-13/AD-5 | 新 AD |
| ADV-6 | 计量计数器双进程并发写（丢失更新）+ 预算作用域 AD-7≠FR-23 | high | AD-7 vs AD-5/FR-23 | 收紧 AD-7 |
| ADV-7 | sources 健康度：worker 产出 vs "sources 只有 sources 模块写" | medium | AD-5 vs FR-16/17 | 收紧 AD-5 |
| ADV-8 | Web 感知 worker 写入机制（角标实时/Backfill 进度）spine 沉默 | medium | FR-3/FR-13 无对应 AD | conventions 补条目 |
| ADV-9 | roles 跨模块契约不全：粗筛词表/快捷操作建议/settings 无家 | medium | AD-9 vs FR-9/FR-2/FR-26 | 收紧 AD-9 |
| ADV-10 | 归档/恢复与在途评估的竞态无 AD 管辖 | medium | AD-9/AD-5 vs FR-11/21/25 | 新条文 |
| ADV-11 | 保留策略与再抓取、无正文评估的交互未定 | low | §7 vs AD-4/AD-6 | 新条文 |

## 2. 洞穴详述

### ADV-1（blocker）— AD-2 与 AD-5 在 `jobs` 表写权上正面矛盾

**条文对撞**：AD-5 Rule 原文"`items/evaluations/aggregations/jobs` **只有 pipeline 写**"；AD-2 Rule 原文"Web 触发任何流水线动作……**只 `INSERT INTO jobs`**"。同一张表，一条说 Web 必须写，一条说只有 pipeline 能写。不存在让两个 builder 同时严格合规的单一实现。

- **Builder-W**（背书 AD-2）：Backfill 按钮的 server action 直接 `INSERT INTO jobs (type, role_id, window, status) VALUES ('pipeline.evaluate.backfill', …, 'pending')`，并加一层"已有同型 pending job 则拒插"的应用层幂等锁（满足 FR-13"重复点击不排队"）。
- **Builder-P**（背书 AD-5）：按 Prevents 条款做写权收口——pipeline 仓库层断言 jobs 的写入只来自 pipeline 代码路径，CI 有"模块写权"测试；为 Web 入口另设 inbox 表 `job_requests`（不在 AD-5 清单内，默认归 pipeline），worker 搬运成 jobs。
- **对接失败**：W 的 INSERT 被 P 的写权测试判红；或双方都写 jobs，但 W 的列集（无 `lease_until`/`claimed_by`）与 P 的领取协议踩空。
- **封洞**：改 AD-5 为——"`jobs`：pipeline 拥有全部列与一切 UPDATE/DELETE；Web 仅可 INSERT 固定列子集（id/type/payload/created_at，status 取默认 `pending`），此为 AD-2 的显式例外"；或反过来引入 job_requests 收件箱并改写 AD-2 为"Web 只 INSERT job_requests"。二选一写死。

### ADV-2（blocker）— 情报身份模型二义：ITEMS 一表两义

ER 里 ITEMS 同时承担两个身份：原始条目（`url_hash UK` 每 URL 一行、`SOURCES ||--o{ ITEMS "产出原始条目"`）和情报（EVALUATIONS/READ_STATE/FAVORITES 的外键目标、FR-20"评估每情报一次"）。`ITEMS }o--|| AGGREGATIONS : "多源聚一"` 两种读法都合规：

- **Builder-P 读法 A**：ITEMS=原始条目，AGGREGATIONS 行才是情报 → 评估阶段以聚合组为单位组装，evaluations 语义键是 (aggregation_id, role_id)。
- **Builder-W 读法 B**：ITEMS=情报（url_hash 为情报规范 URL），AGGREGATIONS 是多来源链接表 → 角标/卡片查询直接 join items。
- **对接失败**：evaluations 挂点不同，command 的全部查询、FR-5"来源徽章"渲染、FR-3 角标计数在对方 schema 上跑不通。且两种读法都答不出：两条已各自评估过的情报事后判定相似要合并时，宿主 id 谁保留？旧 evaluations/read_state/favorites 行迁不迁、如何原子迁移（AD-5 只管"谁写"，不管迁移规则）？聚合后情报的规范 title/body 取哪个来源——AD-4 数据位的输入直接依赖此规则？embedding 存原始条目（供相似度）还是聚合后重算、多来源正文不同以谁为准？
- **封洞（新 AD：两层数据模型）**：`raw_entries`（原始条目，url_hash 唯一索引落此，AD-6 相应修订）与 `items`（情报）分表，均 pipeline 写；evaluations/read_state/favorites 只挂 items；聚合合并的宿主选择规则（如保留最早发布者）、被并方的关联行原子迁移规则、规范 title/body 选择规则、聚合完成时以宿主正文重算 embedding，全部写死。

### ADV-3（high）— "首次达标才推" vs AD-4 upsert 抹掉前次分数

FR-25 要求"同一情报 × 同一幕僚只推一次；分数升到 ≥4 的首次达标推一次；重复评估不重推"；FR-14 要求"Backfill 产生的高优只计角标不推送"。而 AD-4 规定"同一 (item_id, role_id) 只有最新一次有效评估（upsert）"——upsert 一执行，前次 score 即被抹除，通知阶段从此无法从 DB 判断"首次达标"。谁拥有"已推送"标记，spine 零规定（ER 无 notifications/push_log 表，AD-5 表清单亦无）。

- **Builder-P 实现甲**（评估 epic）：evaluations 行加 `push_sent` 布尔，通知阶段扫 `score≥4 AND push_sent=0`；Backfill 路径在评估写入时预置 push_sent=1。
- **Builder-P 实现乙**（通知 epic）：独立 `push_log(item_id, role_id)` 唯一表 + 评估 upsert 同事务写 `prev_score` 记录分数迁移。
- **Builder-W**（Backfill epic）按 FR-13"按幕僚原子覆盖"最直白实现为 DELETE+INSERT：甲方案的 push_sent 随 DELETE 复位 → 用户微调规则+Backfill 后历史已推情报全部重推（违反 FR-25 与 SM-C2）；乙方案不受影响。两种都满足 AD-4/AD-5 字面。
- **同族缺口**：ER 的 EVALUATIONS 只有 score/action_note，而 FR-22 要求"标记评估失败"、FR-23 允许"显式已过滤状态"、手动重评入口需要找到失败行——评估行的 status 词表与来源（哪类 job 产出）是 command 与 pipeline 双方依赖的契约，未定。
- **封洞（收紧 AD-4）**：评估行契约扩为 `{score, action_note, status(ok|filtered|failed), prev_score, source_job_type}` 或独立 push_log，唯一约束不变；通知触发条件写死为"status=ok ∧ 本次 upsert 使 score 由 <4 迁至 ≥4 ∧ source_job_type ∉ {backfill}"；push 去重键 (item_id, role_id) 持久化、pipeline 写、跨评估覆盖存活。

### ADV-4（high）— job 行契约：领取、僵尸行、幂等锁、类型注册表

AD-1 说"任何阶段崩溃/重启后，下一轮扫描自然续跑"，状态词表 `pending/processing/done/failed`；但它没有规定**怎么**续跑。

- **Builder-P 甲**：领取=扫 `WHERE status='pending'`。worker 在 processing 中被 kill -9 后，行永远停在 processing——job 丢失，§7 可靠性违约；但没有任何 AD 的字面逼他做 lease。
- **Builder-P 乙**：running 行带 heartbeat/lease_until，超时回收重置 pending——同样合规且可靠。甲乙的 jobs 行形状不同（有无 lease 列、progress 字段是 `{done,total}` 还是 `{phase,percent}`），Builder-W 的 Backfill 进度 UI（FR-13"异步执行并显示进度"）只能猜。
- **幂等锁归属**：FR-13"执行中重复点击不排队第二个任务"。W 在 INSERT 前应用层查重——查与插之间存在完成竞态（第一个 job 刚 done、第二个又排上，评估重跑、token 双耗）。正确解是部分唯一索引 `UNIQUE(type, role_id) WHERE status IN ('pending','processing')`，但"DB 层幂等键"没有任何 AD 提及（AD-6 只管 url_hash 与 (item_id, role_id)）。
- **类型注册表开放**：`pipeline.<stage>.<verb>` 是命名 pattern 不是封闭集合。W 为 FR-11"恢复后……评估立即恢复"造出 `pipeline.evaluate.catchup`，P 的 worker 分发 switch 不认识——丢弃还是报错？同理 FR-22 手动重评、§7 保留任务都在发明新类型。
- **封洞（新 AD：job 生命周期协议）**：领取=单条原子 `UPDATE … WHERE id=? AND status='pending'`；running 行必须带 lease/heartbeat，超时（写死时限）由扫描器重置；幂等触发的部分唯一索引清单列明；progress 字段形状固定；job 类型为封闭注册表，新增类型必须先改本 spine 文件。

### ADV-5（high）— 双进程 SQLite 运行配置与长事务锁策略无主

Consistency Conventions 只定了"一切可变状态在 SQLite（WAL 模式）"。busy_timeout、synchronous、foreign_keys、sqlite-vec 扩展加载、每宿主连接策略——全部无主。shared/db 是"唯一 DB 访问面"，但没说它必须在**每个宿主**以同一组 PRAGMA 开连接。

- **场景**：FR-13"按幕僚整体原子提交（进行中刷新页面不产生半成品评估）"。**Builder-P 甲**用单长大事务实现原子可见性（最直白读法）——better-sqlite3 是同步驱动，该事务持有 SQLite 全库写锁直至提交；期间 **Builder-W** 的已读标记、收藏、roles 保存全部吃 SQLITE_BUSY。AD-5 的"表域单写者"是逻辑划分，SQLite 物理上是全库单写者，跨表照样互斥——AD-5 防不了锁冲突。**Builder-P 乙**用"批次 generation 标记 + 读者过滤"达成同等可见性，无长锁。两种都合规，W 在甲方案下随机 500。
- **封洞（新 AD：双进程 DB 运行契约）**：shared/db 是唯一连接工厂，两宿主统一 `WAL + busy_timeout=5000 + synchronous=NORMAL + foreign_keys=ON + vec 扩展加载`；写事务时长上限（如 1s）；FR-13 的原子性以代际标记而非单长事务达成；SQLITE_BUSY 统一重试包装归 platform。

### ADV-6（high）— 计量计数器双进程并发写 + 预算作用域 AD-7 ≠ FR-23

参谋长（roles 模块、Web 进程、交互式，FR-9）与评估（worker 进程）都必须穿过"唯一计量包装"（AD-3 无例外条款），AD-7 说"token 计数器持久化于 DB（按日重置）"——这是**两进程并发递增的共享行**，且该表不在 AD-5 任何域清单内，归属与增量语义皆未定。

- **Builder-W 的 roles epic 与 Builder-P 的 ports epic 各自实现**：甲用读-改-写（SELECT 再 UPDATE）→ 两进程并发时丢失更新，日预算被超支（FR-23 失效）；乙用原子 `UPDATE counter SET used = used + ?` → 正确。spine 没有要求乙。"预算触顶……置可见状态"的状态行同病：谁写、什么形状、Web 从哪读。
- **预算作用域矛盾**：FR-23 说"超限**暂停评估**"；AD-7 说"预算触顶时 **ports 层拒绝调用**"（一切调用）。甲按 AD-7 连参谋长生成也拒——预算耗尽当天用户连新幕僚都建不了；乙按 FR-23 只停评估。产品行为分叉，两边都能引条文自证。
- **封洞（收紧 AD-7）**：计数表归 shared/platform（AD-5 清单显式扩展或豁免），递增必须单条原子自增语句、禁止读-改-写；预算作用域写死（建议：只约束评估/Backfill，参谋长生成单独小限额）；预算可见状态行形状与读写方固定。

### ADV-7（medium）— sources 健康度：worker 产出 vs "sources 只有 sources 模块写"

FR-16/17 的健康度数据（最近成功/失败时间、连续失败计数）由 worker 的抓取阶段产生；AD-5 却规定"`sources` 只有 sources 模块写"，而 Structural Seed 把 sources 模块画在 app 宿主。

- **Builder-P 甲**：fetch 阶段直写 `sources.health_*` 列——自辩"抓取适配属于 sources 模块在 worker 侧的宿主形态"（spine 从未说 sources 模块是否双宿主，也没说不行）。**Builder-P 乙**：pipeline 自建 `fetch_attempts` 表，期望 sources 模块派生健康度。**Builder-W** 的源管理页直接读 `sources.health_*`——乙方案下该列永远为空，FR-16 的"不健康警示"整体失效，且双方都自认合规。
- **封洞（收紧 AD-5）**：写死其一——"抓取结果统计列（health_*）豁免：fetch 阶段可写该列子集"，或"fetch_attempts 归 pipeline，sources 模块负责物化回写"；并明确 sources 模块的宿主归属（是否随 worker 加载）。

### ADV-8（medium）— Web 感知 worker 写入的机制沉默（FR-3 角标实时 / FR-13 进度）

worker 写完 evaluations 后，Web 怎么知道？SQLite 无 LISTEN/NOTIFY；AD-1 正确地禁了进程内事件，但对 Web 侧感知机制零规定。

- **Builder-W 甲**：5s 轮询 `GET /api/badges`。**乙**：SSE 路由（服务端再轮 DB）。**丙**（忘了这茬）：手动刷新。三者都"不违反任何 AD"：丙之下 FR-3 可测后果"新评估入库后角标实时更新"不可验收；甲乙的 API 面不同，前端 epic 与 API epic 对接失败。
- **封洞（conventions 补条目）**："v1 Web 感知 worker 写入仅经轮询只读端点（角标 ≤5s、Backfill 进度 ≤2s）；SSE/WebSocket 不进 v1"；进度端点读 jobs 行固定 progress 形状（与 ADV-4 绑定）。

### ADV-9（medium）— roles 跨模块契约不全：粗筛词表等生成物无家

FR-9 参谋长生成四件产物：规则三件套、快捷操作建议、粗筛词表、compiled_system_prompt。ER 的 ROLES 只有 `rules(json "三件套")`、`compiled_prompt`、`prompt_overridden`、`hotkey`、`is_active`。

- 粗筛词表是 AD-7"粗筛在评估组装器内执行"的直接输入，快捷操作建议是 FR-6 白盒展示物——两者在 schema 中无家。**Builder-W** 存进 rules JSON 的第 4/5 个键；**Builder-P** 的组装器读独立列 `coarse_filter_words`——互不可见：粗筛永远空转（成本护栏静默失效）或字段缺失报错。AD-9 只钉死了"三件套是唯一事实源"，没钉形状。
- **同族**：FR-2 停留记忆（"一切可变状态在 SQLite"字面禁止 localStorage）与 FR-26 免打扰配置——settings 表不在 AD-5 清单，谁写未定。
- **封洞（收紧 AD-9）**：rules JSON 的 Zod schema 固定为 `{focus_signals[], noise_rules[], report_template, coarse_filter_words[], quick_action_suggestions[]}`，schema 定义放 shared，组装器只读声明字段；settings 表（last_theater、dnd_window）归属与写者写死。

### ADV-10（medium）— 归档/恢复与在途评估的竞态无 AD 管辖

用户归档幕僚的瞬间，worker 正对该幕僚跑评估（FR-21 轮次开始时已装载）。AD-9 管 roles 写、AD-5 管 evaluations 写，没有一条定义二者交错语义。

- **Builder-P 甲**：在途评估照常完成并 upsert（"历史数据保留"精神），W 的角标查询 join is_active 过滤后不可见——合规。**乙**：写前复查 is_active，丢弃在途结果（token 已计量、结果弃置）——同样合规。可观察差异：恢复幕僚后，甲的历史里多出一批乙没有的评估；对"归档零成本"（FR-21）的判定两 builder 结论相反。
- **反向**：FR-11"恢复后导航与评估**立即**恢复"——"立即"是否要求 W 插一个即时评估 job（类型又落回 ADV-4 的开放注册表），还是等下一轮 cron？通知侧 FR-25"对应幕僚活跃时"发送——send 前复查 is_active 的时点未规定，归档竞态下一个推一个不推。
- **封洞（新条文：幕僚生命周期竞态）**：活跃性以轮次装载快照为准；在途评估一律提交（历史保留语义）；通知在 send 前重查活跃；恢复的"立即评估"语义写死（触发注册表内 catchup job，或明确等下一轮）。

### ADV-11（low）— 保留策略与再抓取、无正文评估的交互未定

§7：90 天删未收藏情报正文，"保留任务=job"（Capability Map 末行）。删掉 body_clean 的行：url_hash 命中再抓取时跳过（§7"已入库数据不重抓"）→ 永久无正文；Backfill 窗口（FR-13）扫到它时，AD-4 数据位=标题+正文——标题-only 评估还是跳过？embedding 列删不删？FR-5 卡片对无正文情报如何降级渲染？两个 builder 各自合规地选不同答案，交叉出现"幽灵情报"。
**封洞（新条文）**：保留任务置空 body/embedding 但保留行与 url_hash；再抓取命中且 body 为空时允许刷新正文并重走评估；无正文情报的评估降级规则与卡片降级渲染写死。

## 3. 交叉验证过的非洞（简要）

- AD-10 复用 AD-8 解析器做外链校验：归属清晰，无二义。
- AD-6 URL 规范化单点实现：清晰（唯一索引落表问题已在 ADV-2 计）。
- 参谋长调用必须走 ports：AD-3 无例外条款，清晰（预算归属分叉已在 ADV-6 计）。
- "时间潮汐"类 UI 行为禁令：PRD §5 永久非目标 + FR-1 架构评审项闭环，无攻击面。

## 4. Verdict

**11 个洞：2 blocker（ADV-1 条文互斥、ADV-2 核心数据模型二义）、4 high（ADV-3/4/5/6）、4 medium（ADV-7/8/9/10）、1 low（ADV-11）。** 当前 spine 不足以保证两个独立 builder 产出可对接的实现。建议按上文补 5 条新 AD（两层数据模型、job 生命周期、双进程 DB 运行契约、幕僚生命周期竞态、保留交互）并收紧 6 处现有条文（AD-4、AD-5 两处、AD-7、AD-9、conventions 感知机制）后重审。
