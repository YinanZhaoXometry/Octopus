# Review — Architecture Spine（good-spine checklist）

- **被审文档**：`../architecture-intel-command-center.md`（status: draft, updated 2026-11-23）
- **驱动文档**：`../../prd-intel-command-center/prd-intel-command-center.md`（FR-1~26, UJ-1~3, §7, §5）
- **背景**：initiative 级（governs features）、绿地单人项目
- **审查日期**：2026-11-23
- **Verdict**：**pass-with-fixes**

---

## 逐项判定

### 1. 是否固定了下一级真正会分歧的点？有无漏掉的分歧点？ — **pass，有遗漏**

已固定的分歧点均真实且是 feature/epic builder 层无法自行合理解开的：

| AD | 固定的分歧点 | 判定 |
| --- | --- | --- |
| AD-1 | 队列/事件总线 vs DB 状态机（重启语义） | 真分歧，已定 |
| AD-2 | UI 直调 vs job 行（第二条状态变更路径） | 真分歧，已定 |
| AD-3 | 供应商硬编码 vs ports（DeepSeek↔GLM 切换面） | 真分歧，已定 |
| AD-4 | prompt 拼装点（注入面 + 输出形状漂移） | 真分歧，已定 |
| AD-5 | 表所有权（Web 直改 evaluations 类问题） | 真分歧，已定但枚举不全（见 F1） |
| AD-6 | URL 规范化单点（去重物理基础） | 真分歧，已定 |
| AD-7 | 计量旁路 | 真分歧，已定 |
| AD-8/9/10 | SSRF 边界 / 双数据源漂移 / 内容不可信 | 真分歧，已定 |

**遗漏的分歧点**（builder 会各造一套的部分）：

- **F1（High）**：FR-25"同一情报×同一幕僚只推一次、分数升到 ≥4 的首次达标才推"——AD-4 规定 `(item_id, role_id)` 评估 upsert 只留最新，**评分历史被抹掉**，"首次达标"从 evaluations 表不可推导。推送幂等态（pushed 标记 / notifications 表）在 ER、AD、AD-5 归属枚举中均不存在。FR-26 免打扰配置的存放（哪个模块写、存哪里）同样沉默。FR-14"Backfill 不推送"要求通知阶段感知 job 来源（`pipeline.evaluate.backfill`），Capability Map 把 FR-12~14 归给 AD-1/2/7，但没有任何一条 AD 实际管辖"backfill 评估不得触发通知"。
- **F5（Medium）**：参谋长（FR-9）是 Web 侧同步 LLM 调用：用哪个模型（env 只有单一 `LLM_MODEL`）、是否计入/受限于日预算（AD-7 说预算触顶 ports 拒绝调用——照字面，预算耗尽当天连新幕僚都建不了）未定。
- **F6（Medium）**：时区语义。时间戳全 UTC 存储，但"次日 00:00 自动恢复"（FR-23）、免打扰 23:00–08:00（FR-26）、"过去 24 小时"（FR-12/13）对 UTC+8 单用户是行为级差异；未定、未推迟、未列为开放问题。
- **F7（Low）**：FR-3"新评估入库后角标实时更新"的 Web 感知机制（轮询间隔 vs SSE）未表态。AD-2"读取走普通查询"隐含轮询，但建议显式写一句"Web 不引入服务端推送通道"以封死分歧。

### 2. 每条 AD 的 Rule 是否可执行、真的阻止 Prevents？ — **pass**

逐条核对：AD-1/2/3 可由 import 约束与代码评审执行；AD-4 有 Zod schema + DB 唯一约束两个可检载体；AD-5/6 有明确单点与索引；AD-7 有"ports 层拒绝"机制；AD-8/10 有固定实现位置与复用点（URL 校验复用 AD-8 解析器是好设计）。Prevents 与 Rule 因果成立。

小瑕疵（不阻断）：

- AD-5 自称"表域单一写者"但枚举不封闭：token 计数器表（AD-7 说持久化于 DB）、推送态/DND（F1）无归属，规则对这些表无从适用。
- AD-4"剥离指令样文本"是全部 AD 中唯一软动词规则（剥离什么、怎么剥离不可检），好在定界符+schema 承担了主要载荷；建议改为可检表述（如"数据位内不出现定界符本身+转义/删除系统提示关键字样"）或降级为实现细节。

### 3. Deferred 是否真的可安全推迟？ — **pass-with-fixes**

| Deferred 项 | 判定 |
| --- | --- |
| UI 组件库 | 安全，不动模块边界 |
| RSSHub 自托管 | 安全，fetcher 适配器位已留 |
| **embedding 供应商** | **不安全（F3）**：sqlite-vec 列维度是 schema 级承诺——OpenAI text-embedding-3-small=1536 维、智谱 embedding-3 默认 2048 维，两个 builder 会写下维度不同的不兼容 schema。注记"换供应商不动业务代码"在 port 层为真、在 schema 层为假。修法：现在钉死维度（如 1536）并登记"换供应商=全量重嵌入迁移"，或把维度决策显式列为开放问题 |
| 相似度阈值 | 安全，调参 |
| 移动端/多推送渠道 | 安全，v2 + port |
| 备份策略 | 安全，有 owner（部署 epic） |
| 测试策略与 CI | 安全，落在 AGENTS.md 三文件规则 |

另有**该出现而未出现**的推迟/开放问题条目：预算数字与模型选型（F2，见下）。

### 4. Stack 是否版本钉死、当前？ — **pass**

对照 2026-11-23 registry 实测：

| 项 | 文件值 | 实测 | 判定 |
| --- | --- | --- | --- |
| Next.js | 16.4.6 | 16.4.6 = 最新 stable（2026-11-09 发布，Active LTS） | 钉死且当前 |
| ai（Vercel AI SDK） | 7.0.179 | 7.0.179 = 最新（约 2 天前发布）；要求 Node 22+，与"Node 22 LTS+"自洽 | 钉死且当前 |
| web-push | 4.0.0 | 4.0.0 = 最新（2026-11 初发布的大版本） | 钉死且当前 |
| drizzle-orm | 0.45.4 | 0.45.4 = 最新 stable；注意 1.0.0-rc.5 已存在（2026-10-21） | 当前；1.0 GA 临近，落地 epic 宜盯 |
| Node 22 LTS+ | 地板式 | Node 22 满足 AI SDK 7 的 Node 22+ 硬要求 | 合理 |

次要观察（不阻断）：TypeScript 5.x / Zod 4.x / better-sqlite3 12.x / node-cron 4.x 为 minor 地板而非 patch 钉死——spine 层可接受；rss-parser 2023 年后停更（memlog 有记录、正文未提），落地时建议在 AGENTS.md Gotchas 登记。

### 5. Capability→Architecture Map 是否覆盖全部 FR？ — **pass**

FR-1~26 全部落行（8 个 FR 行 + §7 可靠性 + §7 数据主权两行），frontmatter binds 含 UJ-1~3、§7、§5 永久 Non-Goals。逐 FR 抽查归属正确（FR-12~14→pipeline、FR-15~17→sources、FR-25~26→通知阶段）。唯一注记：FR-14 行的 Governed 列（AD-1/2/7）没有一条真正约束"不推送"语义（并入 F1）。§7 平台/性能目标未落行——属 UX 层，可接受。

### 6. 结构维度三选一（决定/推迟/开放问题）？ — **pass**

| 维度 | 状态 |
| --- | --- |
| 部署/环境 | **决定**：compose 双服务同镜像、共享 SQLite 卷、env 清单+AGENTS.md State truth 回写钩子 |
| infra | **决定**：SQLite WAL + sqlite-vec、无 Redis、node-cron |
| 运维 | **决定**（结构化日志 JSON 行）+ **推迟**（备份，有 owner） |
| 数据 | **决定**（schema seed、保留策略=job）——但通知阶段数据沉默（F1），维度内局部空白 |

无整维度沉默。

### 7. mermaid 是否有效且承载结构？ — **pass-with-fixes**

两张图语法均有效（`A & B --> C` 多源、`-. 文本 .->` 虚线标签、圆柱节点、erDiagram 属性注释均合法），flowchart 真实承载了双宿主/模块/DB 枢纽/ports 结构。**但 ER 图有模型错误（F4）**：

- PRD Glossary 明确区分**原始条目**（抓取产出、去重/聚合前）与**情报**（聚合后），ER 却让 `SOURCES ||--o{ ITEMS : "产出原始条目"`（ITEMS=原始）同时 `EVALUATIONS` 挂在 ITEMS 上（评估对象应是聚合后的情报）、`ITEMS }o--|| AGGREGATIONS : "多源聚一"`（聚合又是情报？）。两个 builder 可分别实现"raw_items + items 双表"与"items + aggregation_group_id 单表"，不兼容。
- `ITEMS }o--|| AGGREGATIONS` 强制每条情报必属一个聚合，与"无聚合的单源情报"矛盾（应为 `|o`）。
- `ROLES ||--o{ EVALUATIONS : "1:1 幕僚×情报"`——`||--o{` 是一对多，标签却写 1:1，自相矛盾（应为 1:N）。

### 8. 范式名是否真的承载了模型？ — **pass（本脊柱最强项）**

"modular monolith + pipes-and-filters、DB 为级间缓冲（state-in-DB）"不是装饰：它直接生成了模块树、AD-1（状态只在 DB）、AD-2（Web 只写 job 行）、worker=哑扫描器、崩溃续跑推论、无 Redis 的栈选择、docker 同镜像双 entrypoint。全文每个重大决定都能回溯到范式，范式也能从文档反推出来。名副其实。

---

## Findings 汇总

| # | 严重度 | 一句话 | 建议修法 |
| --- | --- | --- | --- |
| F1 | **High** | FR-25 推送幂等（"只推一次/首次达标"）与 FR-26 免打扰无物理基础：AD-4 upsert 抹掉评分历史使推送判据不可推导，通知态/DND 无表、无 AD、无 AD-5 归属；FR-14"Backfill 不推送"亦无 AD 管辖 | 增设通知态表（或 evaluations 上的 pushed 位）并纳入 AD-5 归属枚举；AD-1 或新 AD 写明通知阶段按 job 来源抑制；DND 配置归属 command 或 pipeline 写明 |
| F2 | **Medium-High** | PRD §7 Cost 明示"预算数字与模型选型在架构阶段定死"，spine 两者皆未定（模型走 env 可辩护，日预算数字全文未出现）且未进 Deferred/Open Questions | 补默认日 token 预算数值入 Consistency Conventions 或显式登记为开放问题；模型选型一句话定死（env 可切换但 v1 用哪家写明） |
| F3 | **Medium-High** | embedding 供应商推迟不安全：sqlite-vec 维度是 schema 承诺（1536 vs 2048），两 builder 会写下不兼容 schema，"换供应商不动业务代码"在 schema 层为假 | 现在钉死向量维度并登记"换供应商=全量重嵌入迁移"规则 |
| F4 | **Medium** | ER 图混淆"原始条目"与"情报"（SOURCES 直产出 ITEMS、evaluations 挂 ITEMS、聚合独立成表、`}o--||` 强制单例入聚合、1:1 标签配一对多边） | 修正 ER：raw 与情报分表（或单表+group_id），evaluations 挂聚合后实体，聚合关系改 `|o`，标签改 1:N |
| F5 | **Medium** | 参谋长 LLM 调用语义未定：单一 `LLM_MODEL` 是否兼供参谋长、是否计入/受限于日预算（字面上预算触顶连建幕僚都被拒） | AD-7 加一句：参谋长调用是否占预算、是否独立计量 |
| F6 | **Medium** | 时区语义未定："次日 00:00"恢复、免打扰 23:00–08:00、"过去 24h" 窗口在 UTC 存储下对 UTC+8 用户是行为差异 | Consistency Conventions 定一条"业务日界/时段以指挥官本地时区（env 如 `TZ`/`DAY_TZ`）计算，存储仍 UTC" |
| F7 | **Low** | FR-3"角标实时更新"的 Web 感知机制（轮询 vs SSE）沉默 | AD-2 补一句"Web 侧实时性只经轮询查询，不引入服务端推送通道" |
| F8 | **Low** | AD-4"剥离指令样文本"为软动词，全篇唯一不可检 Rule | 改为可检表述或显式标注为实现细节 |

---

## Verdict

**pass-with-fixes** — 范式载荷真实、AD 主体可执行、栈版本实测当前、FR 覆盖完整；需修 F1（通知态物理基础）与 F2（PRD 委托的预算/模型决定）后方可作为 feature 层的可靠基座，F3/F4 在首个落库 epic 前必须修，F5~F8 可随修正批量带上。

## 版本核验来源

- [npm: web-push](https://www.npmjs.com/package/web-push)
- [npm: ai](https://www.npmjs.com/package/ai)、[ai-sdk.dev](https://ai-sdk.dev)
- [npm: drizzle-orm](https://www.npmjs.com/package/drizzle-orm)
- Next.js 16.4.6 / 16.4.x 发布时间线（2026-11 公开报道）
