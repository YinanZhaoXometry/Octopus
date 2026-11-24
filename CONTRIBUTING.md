# Contributing

Process path for octopus. Hard constraints and commands live in
[AGENTS.md](AGENTS.md); the directory map is
[docs/project-structure.md](docs/project-structure.md).

## 1. Planning docs: reading order

Read in this order before touching a feature. All paths are under
`docs/initiative-intel-command-center/`.

| # | Read | Why |
| --- | --- | --- |
| 1 | `brief-intel-command-center/brief-intel-command-center.md` (+ `addendum.md`) | Strategy, competitor research |
| 2 | `prd-intel-command-center/prd-intel-command-center.md` | FR-1~26, **§3 Glossary = term authority**, §5 permanent Non-Goals, §7 constraints |
| 3 | `architecture-intel-command-center/architecture-intel-command-center.md` | Architecture spine, AD-1~18 (final). Stack and env list |
| 4 | `ux-intel-command-center/EXPERIENCE.md`, then `DESIGN.md` | UX spines: keyboard rules, card-flow ordering, visual identity |
| 5 | `tickets/tickets.toml` + `tickets/epic-*/` | Epic board: five epics, table order = build order |
| 6 | `docs/reference/aihot-distillation.md` | What octopus adopted from AIHOT (§8 = decisions) |

Per-area vocabulary and decision records: see `docs/agents/domain.md`.

## 2. Environment setup

Nothing needs installing to read or edit the planning docs. These are the
tools the workflow and the planned stack use, with the versions verified on
this machine on 2026-11-24.

```bash
# BMAD scripts need Python >= 3.11. The default `python3` here is 3.9 — too old.
python3.14 --version          # 3.14.7  (Homebrew); `uv run` works too

# Node 22 LTS+ (spine Stack; AI SDK 7 requires it). Managed by nvm.
nvm ls                       # v22.21.1 and v23.10.0 installed
nvm use 22

pnpm --version               # 10.9.0 — no package.json yet, so nothing to install
docker --version             # 29.5.3 — docker compose arrives with epic-1
```

```bash
python3.14 _bmad/method/scripts/tickets.py status   # epic board: order, after, refined, gated_by
python3.14 _bmad/method/scripts/tickets.py next     # frontier inside epics
```

Critical warnings:

- **Always `python3.14`, never bare `python3`, for `_bmad/` scripts.** 3.9 has no `tomllib`.
- **Node is lazy-loaded by nvm.** In a non-interactive shell `node` fails with `command not found: _nvm_lazy_load`. Run `nvm use 22` in an interactive shell first.
- **`.env` is never committed.** `.env.example` is the template; every variable the code reads appears there and vice versa (AD-18 ④, asserted by test).
- **Boolean env: only the exact string `true` counts as on.** Everything else is off.
- **Do not hand-edit a final spine or the PRD.** Updates go through the owning skill's Update mode and leave a `.memlog.md` line.
- `_bmad/render/` and `_bmad/custom/config.user.toml` are gitignored on purpose: they hold machine-specific paths.

No env vars are read yet. The full future list is pre-declared in the
spine's Conventions table and registered in AGENTS.md State truth by the first
PR that lands code.

## 3. Workflow

### Ownership

- **BMAD** owns product vision, UX, the architecture spine, and the epic board — all in `docs/`.
- **Engineering skills** own assumption stress-testing, specs, vertical-slice issues, TDD, and review — all in `.scratch/` (local markdown, no GitHub Issues).

| Scope | Path |
| --- | --- |
| Small bug, one session | worktree → `/diagnosing-bugs` → `/tdd` → `/implement` → `/code-review` → merge & cleanup |
| Feature, single Phase | `bmad-product-brief` → (`bmad-ux` if UI) → `bmad-architecture` → `/grill-with-docs` → `/to-spec` → `/to-tickets` → `/tdd` → `/code-review` |
| New product, multi-Phase | full pipeline including `bmad-prd` before UX and architecture |

octopus has already been through the full pipeline: the spines are final and
five epics are approved. New single-point work picks its route from the table;
artifacts land in the homes above.

### Phase → Epic → Issue

All tracking is local under `.scratch/`, committed to git. Epics restart at 1
inside each Phase.

```text
.scratch/
└── phase-1-v1/
    ├── epic-1-platform-baseline/
    │   ├── spec.md          # complete user stories & technical spec
    │   ├── epic.md          # slice table, parallel groups, status overview
    │   └── issues/
    │       ├── 01-<slug>.md # Status tracked inline
    │       └── 02-<slug>.md
    └── epic-2-ingest-pipeline/
```

Each `epic-<M>-<slug>/` pairs 1:1 with the BMAD epic of the same number in
`docs/initiative-intel-command-center/tickets/`. The board stays the truth for
what the epics are and their order; `spec.md` and `issues/` say how they are
built. Full conventions: `docs/agents/issue-tracker.md`.

**Parallel planning rule.** When planning a Phase, check module boundaries in
the architecture spine (Design Paradigm, AD-5 table ownership). Mark
independent Epics or slices in `epic.md` as **parallelizable** only when their
code boundaries do not conflict; serialize dependent slices. The phase-1 waves
are already decided (initiative `.memlog.md`, 2026-11-23):

- Wave 0 — epic-1, serial foundation.
- Wave 1 — three parallel lanes: epic-2 ingest, first half of epic-3 (roles module), first half of epic-4 (UI skeleton + fixtures). Contracts are fixed by the spine, so the lanes do not depend on each other.
- Wave 2 — converge: evaluation engine (epic-3 second half) and real data (epic-4).
- Wave 3 — epic-5.

One lane = one session = one worktree. A lane never changes a shared schema or
port; if it needs to, stop and open a decision.

### Per session

1. **Plan on the main checkout.** Spec and issues are committed from `main`
   with precise-path `git add`. Read the spine, PRD §3, and the relevant
   `.memlog.md` before deciding anything.
2. **Create a worktree before any code.** Never implement on `main`.
3. **Build through the frontier.** Take the lowest-numbered open, unclaimed
   issue; set its `Status:`; `/tdd` → `/implement` → `/code-review` inside the
   worktree. Point the session at spec/issue/AD by path rather than
   paraphrasing them.
4. **Merge and clean up** as soon as the merge into `main` is verified.
5. **Distil.** Symptom → root cause → the rule. Put the rule in the first
   home that can hold it: a machine-checkable gate, then AGENTS.md Gotchas,
   then this file, then agent memory.

### Git worktree lifecycle

Every Phase and every bugfix gets a standalone worktree beside the repo.

```bash
# Phase
git worktree add ../octopus-phase-1 -b phase/1-v1

# Bugfix
git worktree add ../octopus-fix-<slug> -b fix/<slug>

# Parallel lane inside a Phase: branch off the Phase branch, merge back into
# the Phase branch first
git worktree add ../octopus-phase-1-epic-2 -b phase/1-v1/epic-2-ingest-pipeline phase/1-v1

# After the merge into main is verified — immediately
git worktree remove ../octopus-phase-1 && git branch -d phase/1-v1
```

Store all BMAD outputs in `/docs`: in this repo the single tree
`docs/initiative-<slug>/` (owner ruling 2026-11-23), never `_bmad-output/`.
Track specs, epics, and issues locally under
`.scratch/phase-<N>-<slug>/epic-<M>-<slug>/` (no GitHub Issues), restarting
Epic numbering at 1 per Phase and parallelizing independent slices when
architecture boundaries allow. Develop every Phase and every bugfix in a
standalone `git worktree`, then remove the worktree and branch after merging
to `main`.

## 4. Current state (2026-11-24)

- Planning is complete: brief, PRD, architecture spine, UX spines are final;
  five epic shells exist with `refined: false`.
- **No application code.** No `package.json`, no lockfile, no `src/`.
- **No orchestrator.** `justfile` and the CI workflow are absent; epic-1
  (`epic-platform-baseline`) wires `just setup/dev/up/spec`, the CI mirror,
  and AGENTS.md Commands together. Until then there is no automated gate;
  review is against the conventions.
- **No git remote.** There are no PRs: a merge into `main` is a local merge.
- The package manager is not yet fixed in a final document; epic-1 records
  the choice in AGENTS.md.
- `prototype/octopus-prototype.html` is a validated throwaway and stays out of
  anything shipped.
- `.scratch/migrate-docs.sh` is a one-off 2026-11-23 migration script that has
  already run.

## 5. Code boundaries

Nothing below exists yet; the rules bind from the first line of code. Map
with per-directory owner lines: [docs/project-structure.md](docs/project-structure.md).

| Module (`src/modules/`) | Owns | Writes | Governed by |
| --- | --- | --- | --- |
| `command` | 指挥台: 战区, 角标, cards, read/搁置/favorites/preferences | `jobs` (INSERT only), `read_state`, `favorites`, `preferences` | AD-2, AD-5, AD-10, AD-15 |
| `roles` | 幕僚 config, 参谋长 draft, 白盒 validation, hotkeys | `roles` | AD-5, AD-9 |
| `pipeline` | Seven idempotent stages, scheduling, job claiming | `raw_entries`, `items`, `item_sources`, `evaluations`, `notifications`, `source_health`, `jobs` (UPDATE/DELETE) | AD-1, AD-4, AD-5, AD-11, AD-13, AD-17 |
| `sources` | Subscription CRUD | `sources` | AD-5 |

| Shared (`src/shared/`) | Owns | Rule |
| --- | --- | --- |
| `db` | Schema, migrations, connection, URL normalization | The only DB access surface; connection PRAGMAs in exactly one place (AD-6, AD-12) |
| `ports` | LLM, embedding, fetcher, push interfaces + adapters | The only route to the outside world; every LLM/embedding call passes the metering wrapper (AD-3, AD-7, AD-8) |
| `platform` | Usage metering, SSRF guard, logging, env | |

Hard rules that cross every module:

- Pipeline state lives only in the DB. No in-process events, no in-memory queues, no stage calling another stage directly (AD-1).
- Business modules import port interfaces, never adapters (AD-3).
- `jobs.type` is a closed enum; a new type is added to the enum and the test first (AD-11, AD-18 ⑤).
- No write transaction longer than one second; LLM calls never run inside a transaction (AD-12).
- Intelligence content is untrusted: escaped in the UI, data-only in prompts (AD-4, AD-10).
- An unverified LLM outcome is `unknown` and is never auto-resent (AD-7).

## 6. Gotchas

- **BMAD scripts fail with `ModuleNotFoundError: tomllib`** (2026-11-23): the default `python3` is 3.9. Run them with `python3.14` or `uv run`.
- **`node: command not found: _nvm_lazy_load`** (2026-11-24): non-interactive shells don't trigger nvm's lazy loader. `nvm use 22` in an interactive shell first.
- **`tickets.py next` prints empty groups** (2026-11-23): it groups tickets inside epics, and no stories are cut yet. Epic order, `refined`, and `gated_by` are in `tickets.py status`.
- **BMAD skills are not installed in every agent.** Only `bmad-agent-po` has a rendered snapshot on this machine. If a `bmad-*` skill is missing, install with the commands in section 7.

## 7. AI agent collaboration rules

One owner (manual testing, planning and board commits on the main checkout)
plus agent sessions (implementation in worktrees). Coordination state is
committed files on `main`: if it is not committed, it does not exist.

- **Never build on the main checkout.** Every Phase and every bugfix runs in a standalone `git worktree`; remove the worktree and branch right after the merge into `main` is verified.
- **Numbers come from the board, not from memory.** `git pull`, run `tickets.py status` / read the `.scratch/` files, then take a number.
- **Precise-path adds on the shared main checkout.** `git add <exact paths>`, never `-A` or `.`. Leave foreign uncommitted work alone: never commit, delete, or overwrite it.
- **Update the directory map in the same commit** that adds or moves a directory (`docs/project-structure.md`).
- **One pipeline per artifact.** Never run BMAD and `/to-spec` / `/to-tickets` over the same scope. Epics come from the BMAD board; slices come from `/to-tickets`.
- **Carry decision IDs.** Reference spine `AD-n` and initiative `R<n>` / `C<n>` by ID in specs and issues; never paraphrase them into a prompt without the path.
- **Use glossary terms verbatim** (PRD §3) in code, docs, and issues. A ticket contradicting an AD or the glossary is surfaced, never silently overridden.
- **Conventions that must never break become gates**, not reminders. Architecture tests (AD-18) are the first gate.
- **BMAD tooling:** `npx skills add bmad-code-org/BMAD-METHOD/skills/core-tools --skill '*'` and `npx skills add bmad-code-org/BMAD-METHOD/skills/method --skill '*'`, then `bmad setup` with the output folder pointing at `/docs` (already configured: `_bmad/config.toml`). Engineering skills: `npx skills@latest add mattpocock/skills`.
- **Standing rulings** are prefixed `owner ruling <date>`:
  - `owner ruling 2026-11-23`: BMAD output stays in the single `docs/initiative-<slug>/` tree rather than split into `docs/product/`, `docs/design/`, `docs/architecture/`.
  - `owner ruling 2026-11-23`: card action terms 「搁置」「降噪」 stay as written (see the initiative ticket's Notes for the revisit condition).
