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
│   └── phase-<N>-<slug>/     planned Created when a Phase's first epic is planned
│       └── epic-<M>-<slug>/
│           ├── spec.md               Complete user stories + technical spec
│           ├── epic.md               Slice table, parallel groups, status overview
│           └── issues/NN-<slug>.md   One vertical slice per file, Status: line inline
└── _bmad/                    exists  BMAD toolchain (scripts + config). Tooling, not docs
    ├── config.toml                   Committed. core.output_folder → {project-root}/docs
    ├── custom/config.user.toml       Gitignored (per-machine)
    └── render/                       Gitignored (machine-specific skill snapshots)
```

Planned application layout (spine "Design Paradigm" + "Structural Seed"; lands
with the first code epics). Module names are singular and lowercase.

```text
src/
  modules/
    command/      planned  指挥台: 战区/角标/卡片/已读/搁置/收藏/偏好. Reads a lot, writes
                           jobs(INSERT), read_state, favorites, preferences only (AD-2, AD-5, AD-15)
    roles/        planned  幕僚域: roles config, 参谋长 generation, 白盒 validation, hotkeys.
                           Sole writer of roles (AD-5, AD-9)
    pipeline/     planned  Seven idempotent stages + scheduling + job claiming. Worker host
                           only; sole writer of the pipeline tables (AD-1, AD-5, AD-11)
    sources/      planned  信息源: subscription CRUD. Sole writer of sources (AD-5)
  shared/
    db/           planned  Schema, migrations, connection, PRAGMA. The only DB access surface;
                           URL normalization lives here and nowhere else (AD-6, AD-12)
    ports/        planned  LLM / embedding / fetcher / push interfaces + adapters. The only
                           route to the outside world; usage metering + receipts (AD-3, AD-7, AD-8)
    platform/     planned  usage metering, SSRF guard, logging, env
worker.ts          planned  Worker service entry (node-cron + job loop)
tests/architecture.test.ts   planned  Five assertions (AD-18); first automated gate (epic-1)
docker-compose.yml planned  app + worker services sharing the SQLite volume
justfile           planned  setup / dev / up / spec (wired by epic-1)
.github/workflows/ planned  CI mirror of `just spec` (wired by epic-1)
.env.example       planned  Env template; two-way closed with code reads (AD-18 ④)
```

Ignored but load-bearing: `.env` and `.env.*` (secrets; only `.env.example` is
committed), `node_modules/`, `_bmad/render/`, `_bmad/custom/*.user.toml`.
