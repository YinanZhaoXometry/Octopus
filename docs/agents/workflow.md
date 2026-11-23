# Workflow

Ownership split: one owner (manual testing + doc/board commits on the main
checkout) + AI agent sessions (implementation in worktrees). Coordination
state = committed files on main — if it is not committed, it does not exist.

## Stage → tool ownership (named, never implicit)

This repo's planning chain is BMAD. Audit 2026-11-23:

| Stage | Skill | Artifact home |
|---|---|---|
| Product brief | `bmad-product-brief` | `docs/initiative-<slug>/brief-<slug>/` |
| PRD | `bmad-prd` | `docs/initiative-<slug>/prd-<slug>/`（§3 Glossary = 术语权威） |
| Architecture spine | `bmad-architecture` | `docs/initiative-<slug>/architecture-<slug>/`（AD-1~18 稳定 ID） |
| UX 双 spine | `bmad-ux` | `docs/initiative-<slug>/ux-<slug>/`（DESIGN.md + EXPERIENCE.md + mockups/） |
| Requirements/切片/看板 | `bmad-agent-po`（Sofia） | initiative 票据 + `tickets/tickets.toml` + `tickets/epic-*/` |

Declared home = `docs/`（owner ruling 2026-11-23，nz-setup-dev-workflow
declared-home 原则；BMAD 运行树为路径耦合，故单棵 initiative 树整体入 docs 而非
拆 product/design/architecture 三处——`core.output_folder` 已指向 `{project-root}/docs`）。
| Grill/深挖 | `grilling` / `bmad-advanced-elicitation` | 结论落 memlog/票据，不另立文件 |
| Build | `bmad-build`（或 `implement`） | per-ticket worktree |
| Code review | `bmad-code-review` / `code-review` | PR |

One spec pipeline per artifact — never two over the same thing. Tool-run
convention: BMAD 输出直接落在上表之家；memlog（`.memlog.md`）是各 run 的
决策审计，随文件夹入库，不手改 final 产物（更新走对应 skill 的 Update 模式）。

## Route by scale (never run the full chain mechanically)

| Work size | Path |
|---|---|
| Small change, one session | straight to build; code-review after |
| One clear feature, stable requirements | grill → spec → tickets → build |
| Feature with a UI/UX surface | UX 双 spine after the PRD |
| Large or unstable requirements | PRD step between brief and UX |
| Project-level (~20+ sessions) | full chain + architecture spine |

octopus 已走完整链（2026-11-23，见 initiative 票据 sources/companions）；
新的单点工作从上表选路，产物落对应之家。

## Epic lifecycle (BMAD-backed)

**0 · Greenlight & claim.** Owner states the problem; Sofia (`bmad-agent-po`)
slices into epics (`tickets.toml`, build order = 表序) and writes epic shells
(`refined: false`). Claim = the commit that lands the slice/shell. `git pull`,
numbers from `tickets.py status`, never from memory.

**1 · Route** by the scale ladder above. Epic detail: refine (`bmad-agent-po`
REFINE) before its stories are planned; UX/architecture runs for an epic land
in the epic's folder as companions.

**2 · Grill & decide.** Read the spine (AD-1~18), PRD §3 Glossary, and the
initiative's memlog FIRST (see domain.md). Challenge assumptions into a
numbered decision table (B1..Bn: value + rationale); decisions land in the
epic's `.memlog.md`, Requirements 落档由 Sofia SPEC 执行。

**3 · Slice tickets.** Sofia TICKETS：每 epic `tickets/tickets-<epic>/tickets.toml`
+ entry（tracer bullet 首位；同代码区一条泳道；共享接口先立 stub 故事）。
Ticket shape 与状态语义见 issue-tracker.md。

**4 · Worktree.** Implementation always in a dedicated git worktree beside
the repo — never on the main checkout. Branch naming:
`epic/p<N>-<epic-slug>` / `<epic>/t<NN>-<slug>`. Parallel lanes override
ports (and service names) so they never collide with the owner's stack.

**5 · Build through the frontier.** Fresh-context implementer per ticket
(`bmad-build`). TDD. Point at spec/tickets/AD by path — never paraphrase
their content into the prompt. Conventions that must never break become
gates (architecture tests, `just spec`), not reminders.

**6 · Gate & merge.** Run `just spec`. Green → PR → merge to main. Merge
verified → delete the worktree and branch, local + remote. Ticket status
moves in its plan file（BMAD board 语义，见 issue-tracker.md）；commit to main.

**7 · Distill.** Symptom → root cause → the rule → where the rule lives →
how to apply. Homes in preference order: (1) a gate, if machine-checkable;
(2) AGENTS.md Gotchas; (3) this file; (4) the nz-dev-workflow skill
(universal lessons); (5) agent memory. Dated provenance on every rule.

Default build shape (proven): one integration branch per spec; a worktree
per ticket; a merger merges finished tickets back; when the frontier empties,
code-review runs on the integration branch and fixes land in one final fresh
implementer; ticket worktrees cleaned up at the end.

## Parallel waves (octopus phase 1, decided 2026-11-23)

Wave 0 = epic-1 串行地基 → Wave 1 三泳道并行（epic-2 摄取 / epic-3 前半
roles 模块 / epic-4 前半 UI 骨架+fixtures；契约由 spine 定死，无相互依赖）→
Wave 2 汇流（epic-3 后半评估引擎 + epic-4 接真数据）→ Wave 3 = epic-5 收口
（SM 取数与 retention 两故事可提前）。**一条泳道 = 一个会话 + 一个 worktree**；
跨泳道不改共享 schema/ports——需要即停下开 decision。

## Worktree discipline
- Never build on the main checkout — it is reserved for the owner's manual
  testing and doc/board commits.
- One worktree + branch per epic; per ticket for parallel lanes.
- Merge = delete: worktree and branch, local + remote, right after the
  merge is verified.

## Cross-session rules
1. **A claim is a commit to main.** Slicing a new epic, refining one, or
   landing board/spec changes ends with commit + push in the same session.
2. **Numbers come from the board, not branch names.** `git pull`, run
   `tickets.py status`（BMAD store），THEN take a number.
3. **Precise-path adds on the shared main checkout.** `git add <exact
   paths>` — never `-A` or `.`. Foreign uncommitted WIP: leave it (or stash
   → pull → pop the union back); never commit, delete, or overwrite it.

## Gates
The one recipe is `just spec` — every gate, every stack, nonzero exit on
first failure. CI (`.github/workflows/ci.yml`) runs the identical sequence.
The sequence lives in three places (justfile, CI job, AGENTS.md Commands);
a change to one lands with the other two in the same commit.

## Standing owner rules
- `owner ruling 2026-11-23`：卡片操作术语「搁置」「降噪」维持原文（见
  initiative 票据 Notes Decision 行，含重访条件）。
Rulings land here prefixed `owner ruling <date>` and every session inherits
them from this file, never from agent memory.
