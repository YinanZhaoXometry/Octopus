# AGENTS.md

## What this is
`octopus` — 个人情报指挥中心 (Intel Command Center)，2026-11-23 定名
（前身占位名 `app`；文件夹与仓库名同步改为 octopus）。
Intended product: TypeScript web app (Next.js 16 App Router 前后端一体)。No
application code exists yet — the repo currently holds the dev-workflow
scaffold + the complete BMAD planning chain under `docs/` (简报 →
PRD → 架构 spine → UX 双 spine → epic 切片). Repo shape: single repo (no
monorepo split). Repo location: /Users/zhaoyinan/Projects/Personal/octopus.

## Repo layout
    AGENTS.md                    ← this file — the repo's brain
    justfile                     ← orchestrator: setup / dev / up / spec
    .github/workflows/ci.yml     ← CI mirror of `just spec`
    prototype/                   ← 交互原型（THROWAWAY，验证后移 throwaway 分支）
    docs/
      agents/                    ← process contract（以下四文件）
        workflow.md              ← epic 生命周期、worktree、跨会话规则、stage→工具表
        issue-tracker.md         ← 票据约定 = BMAD tickets 体系
        triage-labels.md         ← 五角色 + done（映射 BMAD 状态）
        domain.md                ← 词汇/ADR 阅读顺序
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
    .scratch/phase-1/roadmap.md  ← 阶段索引（epic 真值在 docs/…/tickets.toml）
    _bmad/                       ← BMAD 工具脚本（memlog/tickets/配置；工具链，非文档）

## Commands
Orchestrator is `just` (1.46.0 on this machine, truth from code 2026-11-23).

    just setup   # one-time bootstrap — nothing to install yet (2026-11-23)
    just spec    # ALL gates, every stack — today: scaffold+contract presence;
                 # bash, -euo pipefail, nonzero on failure
    just dev     # NOT WIRED — exits 1 until code lands; first epic rewrites it
    just up      # docker compose app+worker — wired by epic-1

All-gates recipe = `just spec`. Keep the justfile recipe, the CI job, and
this section in lockstep: a change to one lands with the other two in the
same commit.
When the first app code lands (epic-1): pnpm + lockfile (record here),
setup → frozen install, add lint/typecheck/architecture-test to spec
（五断言见 spine AD-18），wire dev/up.

## Architecture
No application code yet (2026-11-23) — the binding contract is the
architecture spine:
`docs/initiative-intel-command-center/architecture-intel-command-center/architecture-intel-command-center.md`
（status: final）。Paradigm: modular monolith — Next.js app + worker 双宿主同
镜像，pipeline = pipes-and-filters、SQLite(WAL) 为级间缓冲；18 条 AD（AD-1~18，
含 AIHOT 采纳的回执/旧档准入/架构测试）。Stack 定档与 env 清单见其
Stack/Conventions 节。每栈的 per-stack AGENTS.md 在首个代码 epic 落地时补。

## Conventions
- Coordination state lives in committed files on main (BMAD tickets.toml +
  各 run 的 .memlog.md 决策行)。Enforcement: `just spec` presence gate + PR review.
- Gates stay mirrored across justfile / CI / this file. Enforcement: PR
  review (three-files-one-commit rule, docs/agents/workflow.md).
- Precise-path `git add <exact paths>` on the shared main checkout — never
  `-A` or `.`. Enforcement: PR review; process contract in docs/agents/workflow.md.
- 术语纪律：一切票据/代码命名用 PRD §3 Glossary 原词（战线:战区:幕僚=1:1:1、
  搁置≠归档）。Enforcement: PR review；后续由架构测试断言表名列名（epic-1）。
- BMAD run 文件夹（`docs/initiative-*/` 下）是规划产物之家，memlog 是运行审计，
  不手改已 final 的 spine/PRD——更新走各 skill 的 Update 模式并留 memlog 行。

## State truth
None yet (2026-11-23): no storage keys, no env vars. The full future env
list is pre-declared in the spine's Conventions 节 (DATABASE_PATH /
LLM_BASE_URL/KEY/MODEL / EMBEDDING_* / LLM_DAILY_TOKEN_BUDGET / LOCAL_TZ /
VAPID_* / ADMIN_TOKEN / FETCH_INTERVAL_MIN) — the first PR that lands code
registers here whichever keys it actually reads (name, owner file,
semantics). Boolean env parse: only the exact string `true` counts as on.

## Gotchas
None yet (2026-11-23). First entry earned the hard way lands here, dated:
**<symptom>** (<date>): <root cause>. <imperative rule.>
