# Review — 版本验证镜头（finalize_reviewers 镜头 1）

- **对象**: `architecture-intel-command-center.md`（architecture spine，updated 2026-11-23）
- **审查人**: 版本验证镜头
- **日期**: 2026-11-23
- **任务**: 验证 Stack 表及全文技术决策是否经过 web 核实——当前版本、点名技术是否存在且适配、绿地 starter 的活跃默认值。
- **方法**: ① 与本 session 另一核查员的实测结论逐项比对（直接采信）；② 对实测清单未覆盖的项（better-sqlite3、sqlite-vec、Zod、node-cron、ULID 库、@ai-sdk/openai-compatible、TypeScript、SQLite 本体）以 npm registry API + sqlite.org + GitHub releases 现场复查。

## Verdict: REVISE（修订后通过）

核心框架与 ORM 选型（Next.js 16.4.6、Drizzle 0.45.4、ai@7.0.179、Node 22+、Zod 4.x、node-cron 4.x、sqlite-vec 0.1.x）全部与实测一致，架构不因版本问题动摇；但 Stack 表有 2 处版本断言错误/混淆、1 处绿地默认值明显滞后、1 处依赖缺口、1 处维护风险未标注。修订均限于 Stack 表与一处 Convention，不动 AD 与模块边界。

---

## A. 与已知实测比对（采信清单）

| Spine 断言 | 实测（本 session） | 结论 |
| --- | --- | --- |
| Next.js 16.4.6 | 16.4.6 存在；15.5 为 LTS 双轨 | ✅ 一致 |
| Drizzle ORM 0.45.4 | 0.45.4 为当前稳定；另有 1.0.0-rc.5 | ✅ 一致（建议加注 1.0 RC 存在，落地 epic 时再评估是否跳线） |
| ai 7.0.179（Node 22+） | ai@7.0.179，要求 Node ≥22 | ✅ 一致；Node 22 LTS+ 的理由成立（Node 22 维护期至 2027-04） |
| rss-parser 3.13.0 | 3.13.0 为 latest，但 2023-04 后停更 | ⚠️ 版本号对，维护风险未标注（见 F5） |
| @mozilla/readability 0.6.0 | 0.6.0 | ✅ 一致 |
| web-push 4.0.0 | 4.0.0 | ✅ 一致 |
| embedding 价格 | OpenAI text-embedding-3-small $0.02/1M；智谱 embedding-3 ¥0.5/1M | ✅ spine 未断言价格（Deferred 中推迟选定）——无错报 |
| Prisma / BullMQ | 未采用（Drizzle / DB job 行） | ✅ 不适用，无冲突 |

## B. 本次抽查（实测清单未覆盖项）

| 项 | Spine 断言 | 实测（2026-11-23 现查） | 结论 |
| --- | --- | --- | --- |
| @ai-sdk/openai-compatible | 与 ai 合并一行，共用 "7.0.179" | latest=**3.0.94**（2026-11-20）。dist-tags 显示配对关系：ai v5→1.x、ai v6→2.x、ai v7→**3.x**。该包从未有 7.x | ❌ 版本混淆（F1） |
| TypeScript | 5.x | latest=**7.0.2**（2026-07-08，native 版）；6.0.3 为过渡线；5.x 最后一个为 5.9.3（2025-09-30，已停更 14 个月） | ❌ 绿地默认值滞后（F2） |
| better-sqlite3 | 12.x | latest=**13.2.0**（2026-11-14，engines node≥22）；12.x 末版 12.11.1（2026-06-15），线已终结 | ⚠️ 落后一个大版本（F3） |
| SQLite 本体 | 3.4x | 当前稳定 **3.54.1**（2026-10-16，sqlite.org）；且 better-sqlite3 v12.12.0 就已捆绑 3.53.3、v13.1.1+ 捆绑 3.54.1 | ❌ 断言失真（F3） |
| sqlite-vec | 0.1.x | latest=**0.1.9**（2026-03-31）；alpha 0.1.10-alpha.4 | ✅ 一致（pre-1.0 风险见 F3 附注） |
| Zod | 4.x | latest=**4.6.7**（2026-10-12），4.x 为活跃大版本 | ✅ 一致 |
| node-cron | 4.x | latest=**4.6.0**（2026-07-05），4.x 为活跃线 | ✅ 一致 |
| ULID 库 | 未点名（仅 Convention/AD-6 说"主键 ULID"） | `ulid` 3.0.2（2025-11-30）/ `ulidx` 2.4.1（2024-08-25）均存活 | ⚠️ Stack 缺口（F4） |
| Docker Compose | v2 | v2 为活跃线 | ✅ 一致 |

### sqlite-vec × Drizzle/better-sqlite3 配合现状（抽查附注）

- sqlite-vec 经 better-sqlite3 `db.loadExtension()` 加载为既有模式，可行。
- Drizzle **无第一方 vec0 虚拟表 schema 支持**：`CREATE VIRTUAL TABLE … USING vec0(…)` 需 raw SQL，且 vec0 表须排除在 `drizzle-kit push` 之外（社区封装 `@aeriondyseti/drizzle-sqlite-vec` 仅 v0.1.0，2025-11，不宜依赖）。spine ER 图在 ITEMS 上标了 `vector embedding "sqlite-vec"`，该集成缺口应在 spine 风险或 shared/db 职责中显式承认（raw-DDL 自管迁移）。非版本错误，属适配现状未确认项。

## C. Findings

### F1 [MEDIUM] @ai-sdk/openai-compatible 版本混淆 —— Stack 表
`Vercel AI SDK（ai + @ai-sdk/openai-compatible）| 7.0.179`：7.0.179 只属于 `ai`；`@ai-sdk/openai-compatible` 现行 3.0.94，配 ai v7 的是 3.x 线。按现文安装会 pin 到不存在的版本。**修法**：拆为两行或写 `ai 7.0.179 / @ai-sdk/openai-compatible 3.x`。

### F2 [MEDIUM] TypeScript 5.x 为滞后绿地默认值 —— Stack 表
TS 当前 latest=7.0.2（native，2026-07 起），5.x 止于 5.9.3（2025-09）。绿地项目写"5.x"而不注明 6/7 已至，读作训练数据残留。**修法**：改为显式决策——`7.0.x`（若工具链兼容）或 `5.9.3（有意停留 JS 线，注明理由与 7 迁移窗口）`。

### F3 [MEDIUM] better-sqlite3 12.x 落后 + "SQLite 3.4x" 失真 —— Stack 表
better-sqlite3 latest=13.2.0（node≥22，与 spine 的 Node 22+ 天然兼容），12.x 已于 2026-06 终结；且 12.x 末期即捆绑 SQLite 3.53.x，当前本体 3.54.1——"3.4x" 对 12.x/13.x 驱动都不成立。**修法**：`better-sqlite3 13.x（捆绑 SQLite 3.54.x）`，SQLite 行改为随驱动捆绑说明；同时建议加注 sqlite-vec 仍为 0.1.x pre-1.0。

### F4 [LOW] ULID 库未点名 —— Stack 表缺口
Convention（主键 ULID）与 AD-6 承诺了标识方案，但 Stack 未 pin 库与版本（`ulid` 3.0.2 或 `ulidx` 2.4.1 均为活选项，取舍影响包依赖与维护画像）。Stack 是版本事实面，标识原语属于每个表都要用的横切依赖，**判定：算缺口**。**修法**：Stack 增一行（建议注明所选库及理由一句话）。

### F5 [LOW] rss-parser 维护风险未标注 —— Stack 表
3.13.0 确为 latest，但该包 2023-04 起无更新（约 3.5 年）。绿地新项目把唯一 RSS 解析依赖压在停更库上而 zero 说明，属"版本对但决策未经核实"的典型。**修法**：Stack 或 Deferred 加一句风险注记与备选（如 fast-xml-parser 自组、或 defuddle 类替代），首个落地 epic 实测定夺。

## D. 未发现问题的断言（抽样确认）

- Node 22 LTS+ 的理由（AI SDK 7 要求）与实测一致。
- Prisma/BullMQ 未被引入，与"state-in-DB、无队列"paradigm 自洽，无版本连带。
- embedding 供应商与价格整段推迟（Deferred），未凭训练数据报价格——正确姿势。
- Zod 4.x、node-cron 4.x、web-push 4.0.0、@mozilla/readability 0.6.0、Docker Compose v2：全部与实测一致。

## E. 修订清单（最小 diff）

1. Stack 表：拆分/更正 AI SDK 两包版本（F1）。
2. Stack 表：TypeScript 行改为显式 7.0.x 或 5.9.3+理由（F2）。
3. Stack 表：better-sqlite3 → 13.x；SQLite 行改为"随 better-sqlite3 捆绑（3.54.x）"；可加注 sqlite-vec pre-1.0（F3）。
4. Stack 表：新增 ULID 库一行（F4）。
5. Stack 或 Deferred：rss-parser 停更风险注记（F5）。
6. （建议，非阻塞）shared/db 或风险节：承认 vec0 虚拟表需 raw DDL 且排除于 drizzle-kit push。

---

*证据来源：npm registry API（dist-tags/time，2026-11-23 查询）、sqlite.org/changes.html、github.com/WiseLibs/better-sqlite3/releases、asg017/sqlite-vec；及本 session 前置核查员实测清单（任务书内采信项）。*
