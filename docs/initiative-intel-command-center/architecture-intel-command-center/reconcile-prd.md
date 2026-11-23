---
title: PRD ↔ Architecture Spine 对账（intel-command-center）
status: final
created: 2026-11-23
inputs:
  - ../prd-intel-command-center/prd-intel-command-center.md
  - ./architecture-intel-command-center.md
---

# PRD ↔ Spine 对账报告

## 0. 方法与判定标准

- **归宿** = 某条 AD / 一致性约定 / Stack 行 / Deferred 项约束了该 PRD 条款，或该条款合理下沉为实现细节 / UX 流程（spine 是不变量契约，不是实现清单）。
- 判定三级：**已承接** / **部分承接**（有归宿但关键验收条款悬空）/ **无归宿（gap）**。
- 严重级：**high** = 不变量级矛盾或缺失结构性 seam（照现 spine 实现会违背 PRD 或无从实现）；**medium** = 数据模型 / 约定缺位，需改 spine 补一行即可；**low** = 措辞澄清、登记补全类。
- 核对范围：FR-1~26 全部 Consequences、§7 五类约束、§5 永久 Non-Goals、§8 SM 计量需求、语气性内容甄别。

## 1. 结论摘要

- FR-1~26：17 条已承接，8 条部分承接（FR-1/2/3/9/13/16/25/26），1 条无归宿（FR-14）。
- §7：成本机制、注入防御、SSRF、凭证、重启恢复、结构化日志已承接；**隐私保留策略（90 天任务）归属自相矛盾（G3，high）**；平台性能目标无归宿（L2，low）。
- §5：黑盒幕僚、多用户、24h 上限已承接；**"时间潮汐"永久否决（PRD 标注的架构评审项）spine 正文无承接（L1，low）**。
- SM：SM-1~5 无架构需求；**SM-C2/SM-C3 计量无数据面支撑（并入 G5，medium）**。
- Gap 共 6 项：G1/G2/G3 high，G4/G5/G6 medium；另有 5 项 low 备注。

## 2. 逐条核对表（FR-1 ~ FR-26）

| FR | 关键验收条款（Consequences 摘要） | spine 归宿 | 判定 |
| --- | --- | --- | --- |
| FR-1 | 200ms 切换；导航仅活跃幕僚；**代码无时钟驱动切换路径（架构评审项）** | 后两项：command+roles、AD-9、映射表 FR-1~4 行；200ms 与"无时钟路径"无归宿（→L1、L2） | 部分承接 |
| FR-2 | 会话间持久化"上次战区"；首次落地首个活跃战区 | 语义归 command；**持久化位置无归宿**（约定"一切可变状态在 SQLite"但 ER 无此表，localStorage 亦无约定；→G6） | 部分承接 |
| FR-3 | 计数=score≥4 且未读；**新评估入库后角标实时更新**；进入即已读、离开不回弹 | 计数与已读：AD-5（read_state 由 command 写）、command 读路径；**实时更新无归宿（→G1，high）**；另注：ER 的 READ_STATE 缺 role 维度，而"已读"按战区（glossary）定义，(item_id, role_id) 粒度是角标计算的前置 | 部分承接 |
| FR-4 | 热键自动分配最小可用、释放复用、冲突不可能 | AD-9（roles 模块分配/修改校验 + DB 唯一索引兜底） | 已承接 |
| FR-5 | 卡片字段随幕僚汇报格式；N 来源 N 徽章；新标签打开原文 | command + AD-10（纯文本渲染、外链 http/https 且非私网校验） | 已承接 |
| FR-6 | 收藏/原文/搁置三操作卡片内完成；自定义操作 v2 仅展示 | AD-5（favorites/read_state 归 command 写）、AD-10；v2 执行为 PRD 假设项（建议补入 Deferred，见 L5） | 已承接 |
| FR-7 | 降噪反馈 ≤2 次交互直达红线编辑区 | 映射表 FR-5~7 → command（AD-5/AD-10）；跨 command↔roles 的 UI 联动无不变量需求，合理下沉 | 已承接 |
| FR-8 | 两字段即可创建 | roles 模块 | 已承接 |
| FR-9 | 10s 内返回或明确失败重试；生成物含三件套且 prompt 由字段拼接 | AD-3（LLM 经 ports）+ AD-7（计量无例外）+ AD-9（拼接一致性）；10s SLA 属实现（low）；**参谋长生成是同步 port 调用还是 job 行，AD-2 边界含糊（见 L5）** | 部分承接 |
| FR-10 | 未保存草稿不生效不残留；双视图同源同步 | AD-9（rules 唯一事实源、保存时重编译、prompt_overridden 显式覆盖） | 已承接 |
| FR-11 | 归档即出导航/停评估/留数据；恢复即回 | AD-2（binds FR-11）、AD-5、AD-9 | 已承接 |
| FR-12 | 抽屉内按钮、仅活跃可用、执行由用户决定 | AD-2（Web 只 INSERT job 行） | 已承接 |
| FR-13 | 范围=now-24h 全部情报；幂等锁不排队；**按幕僚整体原子提交（刷新无半成品）**；预算超限暂停次日续跑 | 范围/续跑：AD-1 + AD-7（pending 行下轮扫描自然续跑）；幂等锁：AD-1 幂等变换器精神覆盖，建议明确 job 去重唯一约束（L5）；**原子提交无不变量（→G2，high）** | 部分承接 |
| FR-14 | Backfill 期间推送通道零发送 | **无归宿**：通知阶段无法区分评估来自 backfill 还是常规流水线，AD-4 upsert 还会覆盖历史评估（→G5） | 无归宿 |
| FR-15 | 增删改；删除不删情报；暂停留配置 | sources 模块 + AD-8（URL 白名单入口） | 已承接 |
| FR-16 | 连续 ≥5 失败标记不健康、成功即解除；管理页健康列；**指挥台顶栏警示计数** | 展示面无碍（跨域读随意）；**健康数据的写者冲突：失败计数由 pipeline 抓取阶段产出，AD-5 却规定 sources 表只有 sources 模块可写（→G4）** | 部分承接 |
| FR-17 | 指数退避；单源间隔 ≥30min；robots 禁路径不抓 | AD-8（SSRF/robots/频率上限统一在 fetcher port）+ AD-1（重试为幂等变换）；间隔配置=env `FETCH_INTERVAL_MIN` | 已承接 |
| FR-18 | 可配置调度（默认 30min）；清洗剥噪音 | Stack（node-cron）+ AD-1 + env；清洗阶段归 pipeline | 已承接 |
| FR-19 | 规范 URL 去重只留一条 | AD-6（url_hash 唯一索引、规范化单点实现） | 已承接 |
| FR-20 | 同事件单卡多源徽章；按情报评估；相似度方法留架构 | AD-6 + Stack（sqlite-vec）+ Deferred（相似度阈值） | 已承接 |
| FR-21 | 每轮动态读活跃幕僚；归档零成本；新幕僚零改码装载 | AD-4（单一组装器）+ AD-5 + 映射表 | 已承接 |
| FR-22 | schema 校验失败重试一次→标记"评估失败"→**支持手动重评**；失败评估不计角标推送；超长截断 | **手动重评已承接**：AD-2 规则明文"Web 触发任何流水线动作（Backfill、重评、手动重试）只 INSERT INTO jobs"；失败标记=AD-1 status `failed`；截断=AD-4 | 已承接 |
| FR-23 | 粗筛命中零 LLM 调用；超限停发、状态可见、次日 00:00 自动恢复 | AD-7（粗筛在组装器内、计数器持久化按日重置、触顶 ports 拒绝并置可见状态）；**"次日 00:00"的时区语义无约定（→G6）** | 已承接（含 G6 附注） |
| FR-24 | 输入仅标题+截断正文+prompt；正文不进指令位 | AD-4（数据/指令分离、定界符、4000 字截断）+ AD-10 | 已承接 |
| FR-25 | score≥4 且幕僚活跃才推；**同一情报×同一幕僚只推一次；升到 ≥4 的首次达标才推**；点击跳转战区 | 渠道与隔离：AD-3（push port）+ Stack（web-push）；跳转路由归 UX；**"只推一次/首达才推"需要持久 sent 记录，AD-4 upsert 覆盖评估后无从判定，无归宿（→G5）** | 部分承接 |
| FR-26 | 免打扰时段内静默且**不排队补发**；默认 23:00–08:00 可配置 | 抑制语义合理下沉通知阶段；**窗口配置无存储归宿（env 约定只放凭证/端点，ER 无表）且本地时段语义与"ISO-8601 UTC 存储"约定冲突无裁断（→G6）** | 部分承接 |

## 3. 特别检查项（任务点名七项）

### 3.1 FR-3 角标实时更新 → **G1（high）**
Spine 范式是"Web 只读 DB、worker 唯一写流水线状态"，app 与 worker 为共享 SQLite 卷的两个容器；SQLite 无 LISTEN/NOTIFY，spine 既无轮询/SSE 约定，Deferred 也未留决策位。新评估入库后浏览器如何感知，是"state-in-DB + 双宿主"范式下真实存在的结构性 seam，spine 完全未约束。附注：READ_STATE 按 glossary 是"情报**在某战区**的阅读状态"，ER 中 READ_STATE 仅挂 ITEMS，缺 role 维度——角标按战区计算（count of score≥4 且未读 per role）在现 ER 上无法表达。

### 3.2 FR-13 原子提交 → **G2（high）**
AD-1 的阶段模型是"从 DB 读待处理行，写回结果与状态"的逐行增量写；AD-4 进一步规定评估按 `(item_id, role_id)` upsert。两者叠加的自然实现是逐条提交——Backfill 进行中刷新页面会看到半批新评估，直接违背"按幕僚整体原子提交"验收条款。需要一条不变量（如：backfill 评估先写 staging（带 backfill_run_id），单事务按幕僚切换可见；或等价约定），现 spine 无任何 AD 覆盖。

### 3.3 FR-16 顶栏警示 → 展示面已承接，健康写者冲突 → **G4（medium）**
顶栏警示=command 跨域读 sources 数据，"跨域读随意"已放行，无问题。真正的问题在写侧：连续失败计数、最近成功/失败时间由 pipeline 抓取阶段（worker）产出，而 AD-5 规定 `sources` 表只有 sources 模块（Web 侧）可写。要么增设 pipeline 可写的 `source_health` 表，要么修订 AD-5，spine 两者皆未言。

### 3.4 FR-22 手动重评 → 已承接
AD-2 规则正文显式列举"重评、手动重试"为 Web 只能写 job 行的动作，`pipeline.evaluate.*` job 类型命名约定可承载。无 gap。

### 3.5 FR-26 免打扰 → **G6（medium）**
抑制不排队=通知阶段行为，合理下沉。但（a）免打扰窗口是用户可配置项：一致性约定"env 只放凭证/端点"排除了 env，"一切可变状态在 SQLite"指向 DB，而 ER 无 settings 表、State truth 未登记；（b）23:00–08:00 是本地时段语义，与"时间 ISO-8601 UTC 存储"约定之间缺一条时区裁断（容器默认 UTC 时免打扰会错位 8 小时）；同一边界还影响 FR-23"次日 00:00 自动恢复"。

### 3.6 SM-C 计量需求 → 并入 **G5（medium）**
- SM-C1（情报总量）：items 计数即可，无需 spine 支持。
- SM-C2（推送发送量）：需要发送记录表，spine 无 notifications/push-log 表——与 FR-25"只推一次"、FR-14"Backfill 零发送"共用同一块缺失数据面。
- SM-C3（评估成本随幕僚线性）：需要按幕僚的 token 计量维度；AD-7 计数器仅"按日重置"的全局计数，无 role 维度。

### 3.7 §7 隐私保留策略（90 天任务）→ **G3（high）**
映射表把"§7 数据主权/保留策略"放在 `shared/db（保留任务=job）`，受 AD-1/AD-5 约束——但按 AD-5，`items` 只有 pipeline 可写（删除未收藏正文即是写 items），`jobs` 只有 worker 消费（AD-2），而 shared/db 是"唯一 DB 访问面"的基础设施模块、不是 job 宿主。三条规定互相咬死：保留任务在现 spine 里没有合法宿主。同时"默认 90 天、仅未收藏正文、评估/配置/收藏永久保留"的语义与配置项（保留天数）无任何登记。应改为 pipeline 阶段（如 `pipeline.retention.prune`，天然满足 AD-1 可重入 + 跨域只读 favorites）并修订映射表，或修订 AD-5。

## 4. §7 约束逐项

| 条款 | 归宿 | 判定 |
| --- | --- | --- |
| 成本：低价模型+粗筛+每日护栏；**预算数字与模型选型架构阶段定死** | 机制=AD-7；但 PRD 明确委托架构"定死"的数字与模型，spine 只留 `LLM_MODEL` env 与端口，未给默认预算值/模型结论（→L3） | 部分承接 |
| 提示词注入防御 | AD-4（数据位定界、剥指令样文本）+ AD-10 | 已承接 |
| SSRF 防御 | AD-8（解析后拦私网/环回/链路本地，统一 fetcher port） | 已承接 |
| VAPID 不明文入库 | env 约定 + `VAPID_*` 登记 | 已承接 |
| 数据本地、不外发（除评估请求外） | 范式/Stack 自部署；**注：embedding 聚类也外发标题/正文给第三方 embedding API，与"除评估请求外"措辞有出入（→L4）** | 已承接（附注） |
| 正文保留 90 天（未收藏） | **G3（见 §3.7）** | 无归宿（矛盾） |
| 重启恢复/不重抓/Backfill 可重触发 | AD-1（映射表明示"直接推论"）+ AD-6 幂等 | 已承接 |
| 关键事件结构化日志 | 一致性约定（JSON 行含 module/stage/jobId/itemId） | 已承接 |
| 平台（浏览器/1280px/首屏<1s、切换<200ms） | 无归宿；合理下沉 UX/前端 epic，但建议 Deferred 提一句以免丢失（→L2） | 下沉（low） |

## 5. §5 永久 Non-Goals 逐项

| Non-Goal | 归宿 | 判定 |
| --- | --- | --- |
| 任何版本不得复活时间驱动切换 | frontmatter `binds` 声称承接 §5，但正文无任何 AD/约定操作化；FR-1 第三条验收明确标注"架构评审项"——PRD 把它交给架构，spine 未接（→L1） | 缺承接（low） |
| 不做黑盒幕僚（白盒确认才生效） | AD-9（rules 唯一事实源、保存时编译、显式 override）+ FR-10 映射 | 已承接 |
| 不做多用户/账号/协作 | 一致性约定（无用户体系、单管理员 token） | 已承接 |
| 不做超 24h 回填 | backfill job 语义（窗口常量），合理下沉 | 已承接（下沉） |
| 不做全文重写/摘要阅读、商业化 | 无架构面 | N/A |

## 6. SM 计量需求

- SM-1/2/3/4/5：自报数据或既有时间戳/表可支撑（SM-3 的"保存→首条高优"用 created_at 链可查），无 spine 需求。
- SM-C1：items 计数即可。
- **SM-C2/SM-C3：无数据面支撑（→G5）**——需 notifications 发送记录与按幕僚 token 计量，见 §3.6。

## 7. 语气性内容甄别（判定为无需归宿）

以下为语气/立场表述，功能面已由对应 FR 承接，spine 无需（也不应）为其设不变量：

- §1 "视角切换权完全在用户手里——这是产品立场"：功能面=FR-1；其余为语气。
- §4.4 "消灭'新建完空荡荡'的尴尬"、§4.5 "让源像下属一样可管理，谁在干活谁撂挑子"、§4.7 "系统的心脏"：章节修辞，验收面分别由 FR-12~14 / FR-15~17 / FR-21~24 承接。
- UJ 叙事（"心态从怕漏变为该来的都会来"、"15 分钟内完成"）：旅程语气，度量归 SM-1。
- §6.2 护城河/行动闭环论述：路线图语气；其中"数据不流失"的硬约束已由 §7 保留策略承接（其归宿问题见 G3）。

## 8. Gap 清单与建议归宿

| # | 条目 | 严重级 | 内容 | 建议归宿 |
| --- | --- | --- | --- | --- |
| G1 | FR-3 | high | 角标实时更新无传播通道：双容器共享 SQLite、Web 只读，无轮询/SSE 约定、无 Deferred 决策位；ER READ_STATE 缺 role 维度使按战区角标无法表达 | 新增一条约定或 Deferred 项（"评估/已读变更的 Web 可见性通道由 UX epic 定：轮询间隔或 SSE"）；ER 补 (item_id, role_id) 粒度 |
| G2 | FR-13 | high | "按幕僚整体原子提交"无不变量；AD-1 逐行增量写 + AD-4 逐条 upsert 的自然实现必然暴露半成品 | AD-1 或 AD-4 补一句：backfill 评估经 staging（backfill_run_id）+ 单事务按幕僚切换，或等价原子性约定 |
| G3 | §7 保留策略 | high | 90 天保留任务映射到 shared/db，与 AD-5（items 仅 pipeline 写）、AD-2（job 仅 worker 消费）矛盾，无合法宿主；保留窗口配置未登记 | 改为 pipeline 阶段 `pipeline.retention.prune`（跨域只读 favorites 判定未收藏）并修映射表；窗口入 settings/State truth |
| G4 | FR-16 | medium | 源健康度由抓取阶段产出，AD-5 却把 sources 表唯一写者给 sources 模块 | 增设 pipeline 写的 `source_health` 表，或修订 AD-5 明示健康列例外 |
| G5 | FR-14 / FR-25 / SM-C2 / SM-C3 | medium | 推送侧状态缺位：Backfill 不推送需评估来源标记（provenance），"只推一次/首达才推"需持久 sent 记录（upsert 覆盖后无从判定），SM-C2 需发送量、SM-C3 需按幕僚 token 计量（AD-7 仅按日全局） | 新增 notifications 表（item_id, role_id, sent_at, origin）；AD-7 计数器加 role 维度 |
| G6 | FR-2 / FR-23 / FR-26 | medium | 用户可配状态无存储归宿（上次战区、免打扰窗口、保留天数、预算默认值：env 约定排除之、ER 无 settings 表）；"次日 00:00 / 23:00–08:00"的本地时区语义与 UTC 存储约定缺裁断 | 一致性约定补 settings 归属（表或列）+ 一条时区约定（如 TZ env 或统一本地时区计算边界） |

## 9. 低优先级备注（low）

- **L1（§5/FR-1）**："时间潮汐"永久否决是 PRD 标注的架构评审项，frontmatter `binds` 声称承接而正文无操作化。建议加一行约定："command 模块禁止定时器驱动的路由/视角切换（架构评审项）"。
- **L2（§7 平台）**：首屏 <1s、切换 <200ms 等性能目标无归宿；合理下沉前端 epic，建议 Deferred 提一句防丢失。
- **L3（§7 成本）**：PRD 委托架构"定死"的预算数字与模型选型，spine 未给结论（仅 env 留口）；首个 epic 前应补默认值登记。
- **L4（§7 隐私措辞）**："不向第三方发送除评估请求（标题+正文截断+Prompt）之外的数据"未涵盖 embedding 聚类外发（同样发送标题/正文给第三方 embedding API）；建议 PRD 措辞放宽为"评估与聚合请求"或 spine 声明此边界。
- **L5（边界澄清）**：(a) 参谋长生成（FR-9）是 Web 同步直调 LLM port 还是走 job 行，AD-2 未裁断（它不是七阶段之一，两种读法都通）；(b) FR-13 幂等锁建议落为 job 表 (type, role_id, 活跃窗口) 唯一约束；(c) FR-6 自定义快捷操作 v2、多渠道推送等 v2 项建议集中补入 Deferred 清单。
