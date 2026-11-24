# Issue tracker: Local Markdown

Issues and specs for this repo live as markdown files in `.scratch/` (committed
to git; no GitHub Issues). Set up 2026-11-24.

## Layout: Phase → Epic → Issue

Epics restart at 1 inside each Phase.

```text
.scratch/phase-<N>-<slug>/
└── epic-<M>-<slug>/
    ├── spec.md              # complete user stories & technical spec
    ├── epic.md              # slice table, parallel groups, status overview
    └── issues/
        ├── 01-<slug>.md     # one vertical slice per file, numbered from 01
        └── 02-<slug>.md
```

Current Phase: `phase-1-v1` (the five epics of the v1 system). It is created
when its first epic is planned; nothing is there yet.

## Relationship to the BMAD epic board

The epic board is not duplicated here. Each `epic-<M>-<slug>/` pairs 1:1 with
the BMAD epic of the same number and slug in
`docs/initiative-intel-command-center/tickets/` (`epic-1-platform-baseline` ↔
`tickets/epic-platform-baseline/`). `epic.md` carries the link; the board
stays the truth for what the epics are and their build order.

| Concern | Truth |
| --- | --- |
| Which epics exist, build order, dependencies | `tickets/tickets.toml` |
| What an epic delivers, its Done-when | the BMAD epic shell |
| Slices, parallel groups, slice status | `.scratch/.../epic.md` + `issues/` |

One slicing pipeline per epic: stories are cut with `/to-tickets` into
`issues/`. Do not also cut BMAD story tickets for the same epic.

## Conventions

- Standalone bugfix outside an epic: its own `.scratch/<slug>/` directory with
  a `Status:` line. A bug found inside an epic is an `issues/` file there.
- Status is a `Status:` line near the top of each issue file (see
  `triage-labels.md` for the role strings). `epic.md` mirrors it as ✅ / ⬜ in
  the same commit.
- Comments and conversation history append to the bottom of the file under a
  `## Comments` heading.
- Carry decision IDs into `spec.md` and `issues/`: spine `AD-n`, initiative
  `R<n>` / `C<n>`.

## When a skill says "publish to the issue tracker"

Create a new file under `.scratch/phase-<N>-<slug>/epic-<M>-<slug>/` (or
`.scratch/<slug>/` for a standalone bugfix), creating directories as needed.

## When a skill says "fetch the relevant ticket"

Read the file at the referenced path. The user will normally pass the path or
the issue number directly. Numbers come from the files on disk, never from memory.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a file with one **child** file per ticket.

- **Map**: `.scratch/<effort>/map.md` (the Notes / Decisions-so-far / Fog body).
- **Child ticket**: `.scratch/<effort>/issues/NN-<slug>.md`, numbered from `01`, with the question in the body. A `Type:` line records the ticket type (`research`/`prototype`/`grilling`/`task`); a `Status:` line records `claimed`/`resolved`.
- **Blocking**: a `Blocked by: NN, NN` line near the top. A ticket is unblocked when every file it lists is `resolved`.
- **Frontier**: scan `.scratch/<effort>/issues/` for files that are open, unblocked, and unclaimed; first by number wins.
- **Claim**: set `Status: claimed` and save before any work.
- **Resolve**: append the answer under an `## Answer` heading, set `Status: resolved`, then append a context pointer (gist + link) to the map's Decisions-so-far in `map.md`.
