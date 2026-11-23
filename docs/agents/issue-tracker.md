# Issue tracker: BMAD tickets（本地 markdown store）

Location: `docs/initiative-intel-command-center/tickets/`
（`tickets.py` = `uv run _bmad/scripts/tickets.py --project-root .`；rows carry
`store`。审计更新 2026-11-23；declared home = docs/。）

- `tickets.toml` — **epic 看板真值**：一个 `[[epic]]` 一 epic，表序 = build
  order，`id` 永不复用
- `epic-<slug>/epic-<slug>.md` — epic 票据（壳 → refined → stories 计划）
- `epic-<slug>/tickets/tickets.toml` — 该 epic 的 story/spike/bug entries
- `epic-<slug>/tickets/story-*.md` — leaf 票据（pull 时落盘；status/assignee
  住在同名 `-plan.md`，不入 tracker）

## Ticket shape (entry)

    id / type(story|spike|bug) / title / description / verify（一句话可验）
    covers = ["R<n>"]   ← initiative Requirements ids
    after = [<sibling id> | "<epic id>.<entry id>" | "epic-<slug>"]
    hitl / risk / refine / notes …

状态语义（triage-labels.md 的角色 ↔ BMD 状态）：
`planned`≈needs-triage · `blocked`(blocked_at)≈needs-info · `in-progress`
· `review` · `done`（plan 文件 `Status: done <date> — <commits>`）· `dropped`≈wontfix。

## Frontier

Open + unblocked + ready entries, lowest id first — computed by
`tickets.py next` / `status` from disk every time, never memorized across
sessions.

## Semantics (what skills mean by these phrases)

- **Publish to the tracker** = write the ticket/board files AND commit
  (+push, when a remote exists) to main in the same session. Tracker 远端
  同步走 BMAD store 的 `write`/`query` 动词（如未来配置 tracker）。
- **Fetch ticket** = `git pull`, then `tickets.py status` / `find` fresh —
  numbers and status always from disk.
- 阶段索引：`.scratch/phase-1/roadmap.md` 指向本看板，不另立真值。
