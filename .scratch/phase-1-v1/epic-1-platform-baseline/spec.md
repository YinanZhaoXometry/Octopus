---
type: spec
phase: phase-1-v1
epic: epic-1-platform-baseline
board: docs/initiative-intel-command-center/tickets/epic-platform-baseline/epic-platform-baseline.md
status: ready-for-agent
created: 2026-11-24
---

# Spec — epic-1 平台基线：单仓双宿主跑起来

Status: ready-for-agent (2026-11-24)

## Problem Statement

指挥官要的是一个天天跑的本地情报系统，但仓库里现在只有规划文档——没有任何能启动的东西。后续四个 epic（摄取流水线、幕僚工厂、指挥台、推送加固）全部压在同一条地基上：双宿主怎么起、job 怎么领、schema 怎么迁移、架构约定怎么守。地基不先立起来，每个后续 epic 都要临时做基础设施决定，决定之间必然漂移。

## Solution

一条 `docker compose up`：app 服务（Next.js）出指挥台空壳与心跳端点，worker 服务（同镜像、换入口）按 cron 心跳并原子领取 job；SQLite（WAL）迁移基座与 job 机制（AD-11/12）就位；架构测试五断言（AD-18）进 `just spec` 与 CI；justfile/CI/AGENTS 三文件同步；State truth 登记。后续 epic 从此在"一键起、边界有测试守、凭证全 env"的基座上开工。

## User Stories

角色：**指挥官** = 单用户运营者；**builder** = 后续开发会话（实现者）。

1. As 指挥官, I want 一条 `docker compose up` 同时拉起 app 与 worker 两个服务, so that 不需要记任何手工启动步骤（A3）。
2. As 指挥官, I want app 服务出一个指挥台空壳页面, so that 打开浏览器就能确认 Web 宿主活着。
3. As 指挥官, I want 心跳端点返回 app/DB/worker 三方健康状态, so that 一眼看出三件套谁没起来。
4. As 指挥官, I want SQLite 数据库文件落在 env 指定的本地路径, so that 全数据本地自部署（C4）。
5. As 指挥官, I want 重启 compose 后已提交状态全部保留, so that 后台任务重启可恢复（C5, AD-1）。
6. As 指挥官, I want worker 日志按 cron 打心跳并展示 job 领取结果, so that 我能确认调度循环活着且真的在领 job。
7. As builder, I want jobs 表原子领取（单条 UPDATE…RETURNING）, so that 双宿主下同一个 job 永不被双领取（AD-11）。
8. As builder, I want processing 租约 10 分钟超时回收, so that 崩溃会话留下的僵尸 job 不会永久卡死（AD-11）。
9. As builder, I want dedupe_key 唯一约束幂等入队, so that 重复触发不重复排队（AD-11；FR-13 Backfill 幂等的前置）。
10. As builder, I want jobs.type 闭合枚举 + 枚举测试, so that 新 job 类型必须先进枚举再使用（AD-11, AD-18⑤）。
11. As builder, I want 可重放的 SQL 迁移基座, so that schema 演进每一步可追溯、新环境一键重建。
12. As builder, I want 连接 PRAGMA 只配置于一处（WAL / busy_timeout / synchronous）, so that 双进程写纪律不会散落各宿主（AD-12）。
13. As builder, I want 架构测试①模块边界, so that Web 三模块永远 import 不到 pipeline 内部（AD-18①）。
14. As builder, I want 架构测试②表域写者, so that 任何表的写操作都归属唯一模块（AD-5, AD-18②）。
15. As builder, I want 架构测试③URL 归一化单点, so that 去重规则只存在于 shared/db（AD-6, AD-18③）。
16. As builder, I want 架构测试④env 双向闭环, so that 代码读的每个 env 都在模板里、模板的每个条目都有代码读（AD-18④）。
17. As builder, I want 架构测试⑤jobs.type 枚举断言, so that 枚举漂移直接红灯（AD-18⑤）。
18. As builder, I want 断言失败消息写明违反哪条 AD、防什么事故, so that 红灯自带解释而不是让人猜（AD-18）。
19. As builder, I want shared/ports 四接口（LLM/embedding/fetcher/push）的类型面先立, so that 后续 epic 填适配器时无边界争议（epic 壳 Touch point, AD-3）。
20. As builder, I want 工具链钉死（packageManager + .nvmrc）, so that 每个会话、每个 worktree、CI 用同一套工具。
21. As 指挥官, I want `just setup/dev/up/spec` 统一入口, so that 日常操作不查文档（C7 三文件同步）。
22. As 指挥官, I want CI 镜像 `just spec` 同步骤同顺序, so that 门不依赖我记得本地跑（C7）。
23. As 指挥官, I want epic 收尾建 GitHub 私有仓库并 push, so that CI 真正生效、代码有远端备份。
24. As 指挥官, I want State truth 登记进 AGENTS.md, so that env 清单从第一天就有权威记录（C7）。
25. As builder, I want 心跳 job 演示领取端到端（platform.heartbeat）, so that job 机制是跑通的代码而非纸面设计。

## Implementation Decisions

grill 决策（owner 逐条确认 2026-11-24，编号对应 grill 轮次）：

- **Q1 包管理器**：pnpm@10.9.0，写进 packageManager 字段；安装一律 frozen install。
- **Q2 Node**：22 LTS。.nvmrc 钉 22.21.1（本机已装）；Docker 基镜像 node:22-slim；TypeScript 7.0.2 按 spine Stack。
- **Q3 测试跑器**：vitest；架构测试是它在本仓库的第一个用户。
- **Q4 流程**：跳过 BMAD Sofia REFINE，本 spec 即 refine；spec 落地时壳 `refined` 翻 true、Requirements 由本 spec 承载，initiative `.memlog.md` 记行。
- **Q5 命名**：阶段目录 `.scratch/phase-1-v1/`；Phase 分支 `phase/1-v1`（epic-1 是 Wave 0 串行，直接在 Phase 分支 worktree 上做，无泳道分支）。
- **Q6 远端**：epic 收尾建 GitHub 私有仓库 `octopus`，push main 与 workflow，CI 从此生效；远端地址登记进 AGENTS.md。

spec 内技术定夺（亮给 owner 未被否决，2026-11-24）：

- **宿主拓扑**（A3, spine Structural Seed）：一个镜像两个服务——app（Next.js server）与 worker（同镜像换入口），compose v2，共享 SQLite 卷。
- **DB**（AD-12）：better-sqlite3 + drizzle-orm（spine Stack 定档）；连接 PRAGMA 唯一一处：`journal_mode=WAL`、`busy_timeout=5000`、`synchronous=NORMAL`；任何宿主无超 1 秒写事务。
- **迁移**：drizzle-kit 生成 SQL 文件入库，启动时按序应用、幂等（已应用版本记账）；epic-1 只建 jobs 表；sqlite-vec 等 epic-2 有 items 再进。
- **job 机制**（AD-11）：原子领取、租约 10 分钟、dedupe_key 唯一索引、type 闭合枚举；epic-1 走 AD-11 正门把 `platform.heartbeat` 加为第六枚举成员。
- **worker 循环**：node-cron 定时 tick → 领取 → 执行 → 完成；epic-1 仅 heartbeat 类型（写心跳记录 + 日志）。tick 间隔固定 1 分钟，不走 env——业务抓取间隔 FETCH_INTERVAL_MIN 属 epic-2。
- **心跳端点**：只读，返回 app 进程、DB 读写探测、worker 最近 tick 三项；epic-1 无写接口，故不设 ADMIN_TOKEN——写接口保护从第一个写接口出现的 epic 开始（spine Conventions）。
- **env**（AD-18④）：epic-1 代码只读 `DATABASE_PATH`，`.env.example` 只列它——双向闭环从最小集开始，后续 epic 每加一个读值同步加模板行。spine Conventions 预声明的其余变量等各自 epic 落地时进模板。
- **架构测试五断言**（AD-18）：静态扫描源码文本。现在就有真牙齿的：②表域写者扫描、③URL 归一化位置、⑤枚举闭合、④env 闭环；①模块边界与②③的部分断言先以能通过的最小形态立起来，随代码落地自然收紧。失败消息一律带 AD 号与事故场景。
- **justfile 四目标**：`setup`（frozen install）/ `dev`（Next dev）/ `up`（compose）/ `spec`（全部 gates：vitest 跑架构测试 + 行为测试）；与 CI job、AGENTS.md Commands 三文件同 commit 同步（C7）。
- **CI**：ubuntu-latest，与 `just spec` 相同序列同顺序；push/PR 触发。
- **State truth**：AGENTS.md 登记 `DATABASE_PATH`（名、owner 文件、语义）。
- **ports 接口面**：LLM/embedding/fetcher/push 四端口以纯类型先立，无适配器无调用点（epic 壳 Touch point：接口面归本 epic，实现归后续；AD-3）。

## Testing Decisions

两条接缝（owner 确认 2026-11-24），全仓库接缝总数就此定格，后续 epic 复用：

- **缝 A（主缝，运行时）**：`DATABASE_PATH` 指向一次性 SQLite 文件，测试跑**真实的**迁移函数、job 领取循环、心跳端点处理器——不 mock 数据库、不造假模块（better-sqlite3 是嵌入式的，真文件与 mock 同速，没有理由绕开真东西）。好测试只测外部行为：迁移应用两次 schema 不变；两个真实连接并发领取同一 job 恰好一个赢；租约超时后 job 可被重新领取；同 dedupe_key 二次入队静默跳过；枚举集合与 spine 五成员 + platform.heartbeat 全等；心跳端点返回三项契约。租约时长与 now 做参数注入（生产 10 分钟，测试给短值），不真 sleep。
- **缝 B（静态）**：架构测试读源码文本断言五条（AD-18 钦定缝，无选择余地）。失败消息写"违反哪条 AD、防什么事故"。
- **compose 冒烟是人工验收**，不进 CI：`just up` 后肉眼看心跳端点与 worker 日志——承载壳 Done-when 第一条。
- 先例：仓库无既有测试；本 spec 的两条缝就是后续所有 epic 的先例。

## Out of Scope

- 一切业务功能：抓取/清洗/去重/聚合/评估/通知、信息源管理、幕僚工厂、真实指挥台 UI（空壳不算 UI 功能）。
- sqlite-vec 虚拟表；items/raw_entries 等业务表（epic-2 起）。
- LLM/embedding 真实调用、usage_log/llm_receipts（epic-3）；ports 只有类型面。
- Web Push 与 VAPID env（epic-5）；ADMIN_TOKEN（第一个写接口出现时）。
- 其余 env 读值 FETCH_INTERVAL_MIN / LLM_* / EMBEDDING_* / LOCAL_TZ（各自 epic 落地时进模板）。
- 一切 UX 打磨：空壳页无样式要求，UX spine 从 epic-4 生效。
- 备份策略（spine Deferred）。

## Further Notes

- 流程记录：本 spec 由 grill（6 问全答）+ `/to-spec` 产出，跳过 Sofia REFINE（Q4）；壳已翻 `refined: true`，memlog 已记行。
- 并行提示（壳 Notes 沿用）：本 epic 是唯一不可并行的串行波（Wave 0），完成后开 Wave 1 三泳道。一条泳道 = 一个会话 = 一个 worktree；泳道不改共享 schema/ports，需要即停下开 decision。
- 下一步：`/to-tickets` 切片产出 epic.md 与 issues/（编号从 01，tracer bullet 首位）。
- 环境已知坑（已录 AGENTS.md Gotchas）：BMAD 脚本用 python3.14；nvm 懒加载在非交互 shell 失效；`tickets.py next` 空组 ≠ 没事做。
