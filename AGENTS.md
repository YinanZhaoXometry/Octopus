# AGENTS.md

## What this is
`app` (placeholder name — owner renames via a one-line commit when decided).
Intended product: TypeScript web app (Vite/Next-style frontend + API). No
application code exists yet. Repo created 2026-11-23 by
nz-setup-dev-workflow; current content is the dev-workflow scaffold only.
Repo shape: single repo (no monorepo split).

## Repo layout
    AGENTS.md                    ← this file — the repo's brain
    justfile                     ← orchestrator: setup / dev / up / spec
    .github/workflows/ci.yml     ← CI mirror of `just spec`
    docs/agents/
      workflow.md                ← epic lifecycle, worktrees, cross-session rules
      issue-tracker.md           ← board + ticket file conventions, frontier
      triage-labels.md           ← the five roles + done
      domain.md                  ← glossary/ADR reading order
    .scratch/
      phase-1/roadmap.md         ← the board (epic dirs appear as epics start)

## Commands
Orchestrator is `just` (1.46.0 on this machine, truth from code 2026-11-23).

    just setup   # one-time bootstrap — nothing to install yet (2026-11-23)
    just spec    # ALL gates, every stack — today the only gate is
                 # scaffold-presence; bash, -euo pipefail, nonzero on failure
    just dev     # NOT WIRED — exits 1 until code lands; first epic rewrites it
    just up      # NOT APPLICABLE — no backing services yet

All-gates recipe = `just spec`. Keep the justfile recipe, the CI job, and
this section in lockstep: a change to one lands with the other two in the
same commit.
When the first app code lands: pick package manager + lockfile (record it
here), setup → install command, add lint/typecheck/test to spec, wire dev.

## Architecture
No application code yet (2026-11-23) — nothing to document. The first epic
that lands code fills this section: per-stack bullets and the ONE seam per
cross-cutting concern (auth, data access, state).

## Conventions
- Coordination state lives in committed files on main (board, specs,
  tickets). Enforcement: `just spec` scaffold-presence gate + PR review.
- Gates stay mirrored across justfile / CI / this file. Enforcement: PR
  review (three-files-one-commit rule, docs/agents/workflow.md).
- Precise-path `git add <exact paths>` on the shared main checkout — never
  `-A` or `.`. Enforcement: PR review; process contract in
  docs/agents/workflow.md.

## State truth
None yet (2026-11-23): no storage keys, no env vars. When the first key or
var appears, register it here — name, owner file, semantics.

## Gotchas
None yet (2026-11-23). First entry earned the hard way lands here, dated:
**<symptom>** (<date>): <root cause>. <imperative rule.>
