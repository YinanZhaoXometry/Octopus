# Workflow

Ownership split: one owner (manual testing + doc/board commits on the main
checkout) + AI agent sessions (implementation in worktrees). Coordination
state = committed files on main — if it is not committed, it does not exist.

## Route by scale (never run the full chain mechanically)

| Work size | Path |
|---|---|
| Small change, one session | straight to build; code-review after |
| One clear feature, stable requirements | grill → spec → tickets → build |
| Feature with a UI/UX surface | design doc after the brief |
| Large or unstable requirements | PRD step between brief and UX |
| Project-level (~20+ sessions) | full planning chain + architecture spine |

One spec pipeline per feature — never two over the same artifact.

## Epic lifecycle

**0 · Greenlight & claim.** Owner states the problem in one or two lines —
quote it verbatim in the epic doc. `git pull`, read the newest board
(`.scratch/phase-*/roadmap.md`), take the next free number. Create
`.scratch/phase-<N>/epic-<NN>-<slug>/epic.md` with a status line
`claimed <date>, worktree <dir>, branch <name>`; commit + push to main in
the SAME session. The claim IS the commit.

**1 · Route** by the scale ladder above.

**2 · Grill & decide.** Read existing spine docs / ADRs / glossary for the
area FIRST (see domain.md). Challenge assumptions into a numbered decision
table (B1..Bn: value + rationale). Output: `spec.md` in the epic dir.

**3 · Slice tickets.** Vertical slices as a task graph: one file per ticket
at `issues/NN-<slug>.md`, `Blocked by:` edges, `Bound by:` decision IDs, a
checklist of verifiable outcomes. Never pre-file empty shells.

**4 · Worktree.** Implementation always in a dedicated git worktree beside
the repo — never on the main checkout. Branch naming:
`epic/p<N>-<NN>-<slug>` / `p<N>-<NN>/t<NN>-<slug>`. Parallel lanes override
ports (and service names) so they never collide with the owner's stack.

**5 · Build through the frontier.** Fresh-context implementer per ticket.
TDD. Point at spec/tickets/commits by path — never paraphrase their content
into the prompt. Conventions that must never break become gates, not
reminders.

**6 · Gate & merge.** Run `just spec`. Green → PR → merge to main. Merge
verified → delete the worktree and branch, local + remote; alive only for an
explicit owner-stated reason. Update ticket `Status: done <date> — <commits>`,
epic doc, board row; commit to main.

**7 · Distill.** Symptom → root cause → the rule → where the rule lives →
how to apply. Homes in preference order: (1) a gate, if machine-checkable;
(2) AGENTS.md Gotchas; (3) this file; (4) the nz-dev-workflow skill
(universal lessons); (5) agent memory. Dated provenance on every rule.

Default build shape (proven): one integration branch per spec; a worktree
per ticket; a merger merges finished tickets back; when the frontier empties,
code-review runs on the integration branch and fixes land in one final fresh
implementer; ticket worktrees cleaned up at the end.

## Worktree discipline
- Never build on the main checkout — it is reserved for the owner's manual
  testing and doc/board commits.
- One worktree + branch per epic; per ticket for parallel lanes.
- Merge = delete: worktree and branch, local + remote, right after the
  merge is verified.

## Cross-session rules
1. **A claim is a commit to main.** Opening a phase/epic, allocating
   numbers, landing specs or board rows ends with commit + push in the same
   session.
2. **Numbers come from the board, not branch names.** `git pull`, read the
   newest board table, THEN take a number.
3. **Precise-path adds on the shared main checkout.** `git add <exact
   paths>` — never `-A` or `.`. Foreign uncommitted WIP: leave it (or stash
   → pull → pop the union back); never commit, delete, or overwrite it.

## Gates
The one recipe is `just spec` — every gate, every stack, nonzero exit on
first failure. CI (`.github/workflows/ci.yml`) runs the identical sequence.
The sequence lives in three places (justfile, CI job, AGENTS.md Commands);
a change to one lands with the other two in the same commit.

## Standing owner rules
None yet (2026-11-23). Rulings land here prefixed `owner ruling <date>`
and every session inherits them from this file, never from agent memory.
