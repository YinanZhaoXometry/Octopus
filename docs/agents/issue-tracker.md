# Issue tracker: local markdown

Location: `.scratch/phase-<N>/epic-<NN>-<slug>/`

- `spec.md` — the feature spec (output of grill)
- `epic.md` — epic doc: owner's problem quote (verbatim), decision table,
  status line
- `issues/NN-<slug>.md` — one file per ticket, numbered from 01; never a
  combined file

Ticket shape:

    # NN: <imperative title>
    **What to build:** <outcome, verifiable in one review>
    **Blocked by:** NN, NN        ← local ticket numbers; unblocked = all done
    **Bound by:** B1, AD-N, ADR-NNNN
    **Status:** <role | done <date> — <commits>>
    - [ ] verifiable outcome …

Status holds one of the triage roles (see triage-labels.md); completed work
records `done <date> — <commits>`. Comments append under `## Comments`.

## Frontier
Open + unblocked + unclaimed tickets, lowest number first. Computed from
the ticket files on disk every time — never memorized across sessions.

## Semantics (what skills mean by these phrases)
- **Publish to the tracker** = write the ticket/board files AND commit
  (+push, when a remote exists) to main in the same session.
- **Fetch ticket** = `git pull`, then read the board and the frontier
  ticket files fresh — numbers and status always from disk.
