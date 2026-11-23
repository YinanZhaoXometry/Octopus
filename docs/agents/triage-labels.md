# Triage labels

Five roles + done, written on the ticket's `**Status:**` line.

- `needs-triage` — fresh, not yet looked at
- `needs-info` — waiting on the owner or an external answer
- `ready-for-agent` — an agent session can build it as-is
- `ready-for-human` — needs the owner's hands or judgment
- `wontfix` — closed without building; keep the ticket and record why

Completed work records `Status: done <date> — <commits>`.

BMAD store mapping (audit 2026-11-23, see issue-tracker.md): `needs-triage`
≈ entry `planned` · `needs-info` ≈ `blocked`(blocked_at/blocked_reason) ·
`ready-for-agent` ≈ `backlog`/`in-progress` 无 unknown · `ready-for-human` ≈
`hitl = true` 的 entry · `wontfix` ≈ `dropped`（留票据记原因）· done ≈ plan
文件 `done <date> — <commits>`。

