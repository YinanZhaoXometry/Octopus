# AGENTS.md

## What this is
`octopus` — 个人情报指挥中心 (Intel Command Center)，2026-11-23 定名
（前身占位名 `app`；文件夹与仓库名同步改为 octopus）。
Intended product: TypeScript web app (Next.js 16 App Router 前后端一体)。
Application code: **Phase 1 五 epic 已收官**（2026-11-24，main；摄取/幕僚+评估/
指挥台/推送加固全链，74 tests）。完整 BMAD 规划链在 `docs/`（简报 → PRD → 架构 spine → UX 双 spine →
epic 切片）。Repo shape: single repo (no monorepo split). Repo location:
/Users/zhaoyinan/Projects/Personal/octopus.

## Repo layout
Annotated map (canonical): `docs/project-structure.md` — update it in the
same commit that adds or moves a directory.

    AGENTS.md                    ← this file — the repo's brain
    CONTRIBUTING.md              ← reading order, env setup, workflow, gotchas
    README.md                    ← intro + pointers only
    prototype/                   ← 交互原型（THROWAWAY，验证后移 throwaway 分支）
    docs/
      project-structure.md       ← 目录地图（canonical）
      agents/                    ← 工程技能读取的 per-repo 配置（issue-tracker /
                                    triage-labels / domain）
      reference/                 ← 外部参考的蒸馏（aihot-distillation.md，含 §8 采纳决议）
      initiative-intel-command-center/     ← **BMAD 规划链之家**（2026-11-23 审计：
                                             declared home = docs/；单棵树保相对链接）
        initiative-intel-command-center.md ← 票据根：R1~R8/C1~C10 + .memlog.md 决策审计
        brief-intel-command-center/        ← 产品简报 + 附录（竞品调研）
        prd-intel-command-center/          ← PRD（FR-1~26；§3 Glossary = 术语唯一权威）
        architecture-intel-command-center/ ← 架构 spine（AD-1~18）+ HTML 漫游
        ux-intel-command-center/           ← DESIGN.md + EXPERIENCE.md + mockups/
        tickets/tickets.toml               ← **epic 看板真值**（build order）
        tickets/epic-*/                    ← epic 壳（refined: false，Requirements 待落）
    .scratch/                    ← 本地 spec/epic/issue 跟踪（入库）：
                                    phase-<N>-<slug>/epic-<M>-<slug>/
    _bmad/                       ← BMAD 工具脚本（memlog/tickets/配置；工具链，非文档）

## Commands
Orchestrator is `just`. 三文件同步：justfile / `.github/workflows/ci.yml` /
本节——改其一，三者同 commit。工具链已钉死（epic-1 spec，2026-11-24）：
pnpm@10.9.0（packageManager 字段）、Node 22（`.nvmrc` = 22.21.1）、Docker
node:22-slim。

    just setup   # pnpm frozen install（lockfile 漂移即失败）
    just dev     # Next dev（指挥台）
    just spec    # ALL gates（tsc --noEmit + vitest：架构测试 + 行为测试），非零即败
    just up      # docker compose app+worker 双宿主（共享 SQLite 卷；down 用 docker compose down）
    just backup  # 手动立即备份（worker 每日自产 platform.backup 同一路径；backups/ 保留 7 份）
    just doctor  # 宿主栈体检：daemon/:3000 监听者/盘水位/卷库完整性/备份新鲜度/env 在场逐项 ✓/⚠/✗（✗ 非零退出；在 main checkout 跑——worktree 无 .env）

    python3.14 _bmad/method/scripts/tickets.py status   # epic board: order, after, refined, gated_by
    python3.14 _bmad/method/scripts/tickets.py next     # frontier inside epics

    git worktree add ../octopus-phase-<N> -b phase/<N>-<slug>    # Phase worktree
    git worktree add ../octopus-fix-<slug> -b fix/<slug>         # bugfix worktree
    git worktree remove ../octopus-phase-<N> && git branch -d phase/<N>-<slug>   # after merge to main

## Dev workflow
Process detail: `CONTRIBUTING.md`. Tracker conventions:
`docs/agents/issue-tracker.md`.

> Store all BMAD outputs in `/docs` — in this repo the single tree
> `docs/initiative-<slug>/` (owner ruling 2026-11-23) — never `_bmad-output/`.
> Track specs, epics, and issues locally under
> `.scratch/phase-<N>-<slug>/epic-<M>-<slug>/` (no GitHub Issues), restarting
> Epic numbering at 1 per Phase and parallelizing independent slices when
> architecture boundaries allow. Develop every Phase and every bugfix in a
> standalone `git worktree`, then remove the worktree and branch after
> merging to `main`.

Ownership: BMAD owns the vision/UX/architecture spines and the epic board
(`tickets/tickets.toml`). The engineering skills (`/grill-with-docs` →
`/to-spec` → `/to-tickets` → `/tdd` → `/code-review`) own specs and
vertical-slice issues. One pipeline per artifact: epics come from the board,
slices come from `/to-tickets`.

## Agent skills

### Issue tracker

Local markdown under `.scratch/phase-<N>-<slug>/epic-<M>-<slug>/` (no GitHub
Issues); each folder pairs 1:1 with a BMAD epic on the board. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five roles (`needs-triage` / `needs-info` / `ready-for-agent` / `ready-for-human` / `wontfix`), written on the issue file's `Status:` line. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: glossary = PRD §3, decisions = spine AD-1~18; `docs/adr/` lazily created. See `docs/agents/domain.md`.

## Architecture
No application code yet (2026-11-23) — the binding contract is the
architecture spine:
`docs/initiative-intel-command-center/architecture-intel-command-center/architecture-intel-command-center.md`
（status: final）。Paradigm: modular monolith — Next.js app + worker 双宿主同
镜像，pipeline = pipes-and-filters、SQLite(WAL) 为级间缓冲；18 条 AD（AD-1~18，
含 AIHOT 采纳的回执/旧档准入/架构测试）。Stack 定档与 env 清单见其
Stack/Conventions 节。每栈的 per-stack AGENTS.md 在首个代码 epic 落地时补。

## Conventions
- Precise-path `git add <exact paths>` on the shared main checkout — never
  `-A` or `.`.
- 术语纪律：一切票据/代码命名用 PRD §3 Glossary 原词（战线:战区:幕僚=1:1:1、
  搁置≠归档）。后续由架构测试断言表名列名（epic-1）。
- BMAD run 文件夹（`docs/initiative-*/` 下）是规划产物之家，memlog 是运行审计，
  不手改已 final 的 spine/PRD——更新走各 skill 的 Update 模式并留 memlog 行。

## State truth
First registration 2026-11-24 (epic-1). 未来清单仍以 spine Conventions 节
预声明为准（LLM_BASE_URL/KEY/MODEL / EMBEDDING_* / LLM_DAILY_TOKEN_BUDGET /
LOCAL_TZ / VAPID_* / ADMIN_TOKEN / FETCH_INTERVAL_MIN——各自 epic 落地时登记）。
Boolean env parse: only the exact string `true` counts as on.

| Key | Owner file | Semantics |
| --- | --- | --- |
| `DATABASE_PATH` | `src/shared/db/connection.ts`（defaultDbPath） | SQLite 库文件路径；app 与 worker 必须指向同一文件（compose 卷 `/data/octopus.db`）。缺省 `./data/octopus.db`（gitignored）。每日备份写同目录 `backups/` 子目录（epic-6 票 03，保留 7 份，随 data/ gitignored）。 |
| `FETCH_INTERVAL_MIN` | `src/shared/platform/env.ts`（envInt；消费 `src/modules/pipeline/fetchStage.ts`） | 抓取轮询间隔（分钟）；单源间隔下限 5 分钟常量。缺省 30。 |
| `EMBEDDING_BASE_URL` / `EMBEDDING_API_KEY` / `EMBEDDING_MODEL` | `src/shared/ports/embedding/openai.ts` | 智谱 embedding-3（2048 维，AD-16）；无 key → 聚合降级全 1:1。 |
| `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL` | `src/shared/ports/llm/deepseek.ts` | deepseek-chat（AD-16）；无 key → 参谋长手动起草兜底、评估 job 显式失败。 |
| `LLM_DAILY_TOKEN_BUDGET` | `src/shared/ports/metering.ts`（isLlmBudgetPaused） | LLM 日 token 预算（input+output，仅计 `evaluate`/`backfill`/`meta`、不含 `aggregate` 嵌入消耗）；触顶时全体 LLM 调用门控暂停（评估退回 pending、参谋长/未命中缓存的快捷操作返 429 `budget-paused`），次日 00:00（LOCAL_TZ）自动恢复。缺省 1,000,000。 |
| `LOCAL_TZ` | `src/shared/platform/env.ts`（localDate） | 次日边界/免打扰窗口/Backfill 日期折算时区。缺省 Asia/Shanghai。 |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | `src/shared/ports/push/webpush.ts` | Web Push（FR-25）；无 key → 通知通道关闭（不写 notifications 行，高优仍计角标）。 |
| `ADMIN_TOKEN` | `src/middleware.ts`（决策在 `src/shared/platform/adminGuard.ts`） | 写接口守卫（epic-16，spine Conventions）：拦 /api 的 POST/PUT/PATCH/DELETE；未配置=守卫关闭（localhost 信任模型）。配置后浏览器先 /login 落 httpOnly cookie，API 客户端带 `x-admin-token` header；`/api/auth` 自身豁免（路由自校验）。 |
| `PUBLIC_BASE_URL` | `src/modules/pipeline/notify.ts` | 推送深链基地址（点击通知打开的 origin）。缺省 http://localhost:3000。 |
| `BARK_URL` | `src/shared/ports/push/bark.ts` | Bark 推送端点（含 key，epic-10）；缺省=通道关闭。 |
| `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` | `src/shared/ports/push/telegram.ts` | Telegram Bot 推送（epic-10）；两者都配才启用。 |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` / `SMTP_TO` | `src/shared/ports/push/email.ts` | 邮件推送（epic-15）：HOST/FROM/TO 三必需，缺一通道关闭；PORT 默认 465（secure）。 |
| `TELEGRAM_API_BASE` | `src/shared/ports/push/telegram.ts` | Telegram API 基址（测试钩子，生产勿填）。缺省 https://api.telegram.org。 |
| `TRUSTED_FETCH_HOSTS` | `src/shared/ports/fetcher/http.ts`（isTrusted） | 自托管源信任名单（epic-8）：逗号分隔 host:port **精确匹配**豁免 AD-8 私网判定（robots/UA/超时照旧，名单外 fail-closed）。缺省空=零豁免。 |

Remote: `github.com/YinanZhaoXometry/octopus`（private），2026-11-24 登记
（epic-1 票 07）——push main，CI 随 push/PR 触发。

## Gotchas
New entries land here, dated: **<symptom>** (<date>): <root cause>. <imperative rule.>

- **ENOSPC 后 daemon/VM 全线 `input/output error`——colima stop+start 即愈，但先抢数据** (2026-11-25):
  磁盘满把 containerd 内容库与 VM 根 FS 元数据打伤（`docker image ls`/`system df`
  枚举即 blob I/O error，`colima exec` 连 bash 都起不来）。`colima stop`（争取干净
  落盘）+ `colima start`（ext4 journal 重放）自愈，卷数据零损——**重启前先抢库**：
  `docker run --rm -v octopus_octopus-data:/vol:ro -v "$PWD/data:/out" node:22-slim
  sh -c 'cp /vol/octopus.db /vol/octopus.db-wal /vol/octopus.db-shm /out/'`——
  三件套缺一不可（容器崩死没 checkpoint，单拷主文件=部分快照，同金标 Gotcha 之训）。
- **金标标注对生产库要先停栈再取库** (2026-11-25): `docker cp` 活库主文件不带 WAL=部分快照
  （评估行会缺）。流程：`docker compose stop`（优雅停=checkpoint）→ `docker run --rm
  -v octopus_octopus-data:/vol -v "$PWD/data:/out" octopus-app cp /vol/octopus.db /out/vol.db`
  → `DATABASE_PATH=$PWD/data/vol.db pnpm exec tsx scripts/golden.ts sample <roleId>` →
  `… label <roleId>` 键盘标注 → `just up` 起回。golden 文件在 data/golden/（gitignored 本地主权）。
- **中文生态源要自托管 RSSHub，不是加公共实例** (2026-11-25): `just up-cn`（compose profile cn，
  镜像 ~1GB 按需拉取）起 RSSHub 于宿主 1200；`.env` 设 `TRUSTED_FETCH_HOSTS=127.0.0.1:1200`；
  源管理页加 `http://127.0.0.1:1200/<route>`（route 查 docs.rsshub.app）。默认 `just up` 不含它。
- **数据库零备份 = 磁盘一坏全部个人决策档案丢失** (2026-11-24): SQLite 是唯一
  状态（AD-12），评估/幕僚配置/收藏永久保留（PRD §7 数据主权），没有第二副本。
  worker 每日自产 `platform.backup`（better-sqlite3 备份 API，WAL 一致快照）写
  `DATABASE_PATH` 同目录 `backups/octopus-<LOCAL_TZ 日期>.db`，保留 7 份；
  `just backup` 手动立即备份——大改 schema 或升级前先手动跑一次。恢复：
  `docker compose down` → 备份文件覆盖 `DATABASE_PATH` 指向的库文件 → `just up`。
- **BMAD scripts fail with `ModuleNotFoundError: No module named 'tomllib'`**
  (2026-11-23): the default `python3` is 3.9.5. Run them with `python3.14`
  (or `uv run`), never bare `python3`.
- **`node: command not found: _nvm_lazy_load`** (2026-11-24): non-interactive
  shells don't trigger nvm's lazy loader. Run `nvm use 22` in an interactive
  shell before any Node command.
- **`tickets.py next` prints empty groups** (2026-11-23): it groups tickets
  inside epics and no stories are cut yet. Read epic order, `refined`, and
  `gated_by` from `tickets.py status`; empty `next` ≠ nothing to do.
