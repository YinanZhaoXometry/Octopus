# Project Structure

> **Drift rule:** update this map in the same commit that adds or moves a directory.

Legend: **exists** = on disk and tracked (2026-11-24) · **planned** = does not
exist yet; the epic that lands it is named. Single repo, no monorepo split.

```text
octopus/
├── AGENTS.md                 exists  Hard constraints, commands, conventions, gotchas
├── CONTRIBUTING.md           exists  Reading order, env setup, workflow
├── README.md                 exists  Intro + pointers only
├── prototype/                exists  THROWAWAY interactive prototype (octopus-prototype.html)
│                                     Owns: nothing. Never imported or shipped.
├── docs/                     exists  Planning chain + reference + skill config
│   ├── project-structure.md  exists  This map
│   ├── agents/               exists  Per-repo config the engineering skills read
│   │                                 (issue-tracker / triage-labels / domain). Owns: where
│   │                                 issues live, label strings, domain reading rules.
│   ├── reference/            exists  Distillations of external projects
│   │                                 (aihot-distillation.md, §8 = adoption decisions).
│   │                                 Owns: reference material only; never binding over a spine.
│   └── initiative-intel-command-center/   exists  BMAD planning chain (one tree, relative links)
│       ├── initiative-intel-command-center.md   Ticket root: R1~R8, C1~C10
│       ├── .memlog.md                            Initiative-level decision audit (append-only)
│       ├── brief-intel-command-center/          Product brief + addendum (competitor research)
│       ├── prd-intel-command-center/            PRD. §3 Glossary = term authority
│       ├── architecture-intel-command-center/   Architecture spine, AD-1~18 (status: final)
│       ├── ux-intel-command-center/             DESIGN.md + EXPERIENCE.md + mockups/
│       └── tickets/                    Epic board
│           ├── tickets.toml            Epic truth: one [[epic]] each, table order = build order
│           └── epic-<slug>/            Epic shell (refined: false until refined)
├── .scratch/                 exists  Local specs, epics, issues (committed, never ignored)
│   ├── migrate-docs.sh       exists  One-off 2026-11-23 docs-home migration; already run, stale
│   └── phase-<N>-<slug>/     exists  One folder per Phase (current: phase-1-v1)
│       └── epic-<M>-<slug>/
│           ├── spec.md               Complete user stories + technical spec
│           ├── epic.md               Slice table, parallel groups, status overview
│           └── issues/NN-<slug>.md   One vertical slice per file, Status: line inline
├── src/                      exists  Application code (epic-2 in flight)
│   ├── app/                  exists  Next.js App Router: 指挥台(/), /roles, /sources, /favorites,
│   │                             │   /api/{heartbeat,sources,roles,cards,state,counts,favorites}. force-dynamic
│   ├── components/ui/        exists  shadcn/ui components (init epic-2; dark default per UX spine)
│   ├── lib/                  exists  shadcn cn() util
│   ├── modules/              exists  Business modules; names singular lowercase (spine Structural Seed)
│   │   ├── command/          exists  指挥台: 战区/角标/卡片/已读/搁置/收藏/偏好. Reads a lot, writes
│   │   │                             jobs(INSERT), read_state, favorites, preferences only (AD-2, AD-5, AD-15)
│   │   ├── roles/            exists  幕僚域: roles config, 参谋长 generation, 白盒 validation, hotkeys.
│   │   │                             Sole writer of roles (AD-5, AD-9)
│   │   ├── pipeline/         exists  Seven idempotent stages + scheduling + job claiming. Worker host
│   │   │                             only; sole writer of the pipeline tables (AD-1, AD-5, AD-11)
│   │   └── sources/          exists  信息源: subscription CRUD. Sole writer of sources (AD-5)
│   └── shared/
│       ├── db/               exists  Schema, migrations, connection, PRAGMA. The only DB access surface;
│       │                             URL normalization lives here and nowhere else (AD-6, AD-12)
│       ├── ports/            exists  LLM / embedding / fetcher / push interfaces + adapters. The only
│       │                             route to the outside world; usage metering + receipts (AD-3, AD-7, AD-8)
│       └── platform/         exists  usage metering, SSRF guard, logging, env
├── tests/                    exists  Gates. architecture.test.ts = AD-18 five assertions
│                                      (+ behavior tests at seam A: temp DB + real code)
├── justfile                  exists  setup / dev / up / spec
├── vitest.config.ts          exists  Test runner config
├── postcss.config.mjs        exists  Tailwind 4 via @tailwindcss/postcss
├── drizzle.config.ts         exists  Generates SQL migrations into src/shared/db/migrations
│                                      (no push; sqlite-vec raw DDL lives in shared/db/vec, AD-12)
├── .env.example              exists  Env template; two-way closed with code reads (AD-18 ④).
│                                      DATABASE_PATH / FETCH_INTERVAL_MIN / EMBEDDING_*
└── _bmad/                    exists  BMAD toolchain (scripts + config). Tooling, not docs
    ├── config.toml                   Committed. core.output_folder → {project-root}/docs
    ├── custom/config.user.toml       Gitignored (per-machine)
    └── render/                       Gitignored (machine-specific skill snapshots)
```

Planned (named owner epic; flip to exists in the same commit that lands it):

```text
worker.ts          exists  Worker service entry (node-cron schedule per minute; tsx runtime).
                           Boot: openDb(defaultDbPath()) + migrations + tick. Owns: no UI.
Dockerfile         exists  One image, two hosts (node:22-slim); compose swaps command for worker
docker-compose.yml exists  app (next start, :3000) + worker (tsx worker.ts) sharing the octopus-data
                           volume mounted at /data — DATABASE_PATH=/data/octopus.db in both
.github/workflows/ exists  CI mirror of `just spec`; activates when the remote lands (ticket 07)
```

Ignored but load-bearing: `.env` and `.env.*` (secrets; only `.env.example` is
committed), `node_modules/`, `_bmad/render/`, `_bmad/custom/*.user.toml`.
