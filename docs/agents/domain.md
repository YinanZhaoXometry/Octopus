# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase.

This repo's planning chain is BMAD, in one tree under `docs/initiative-intel-command-center/`. There is no root `GLOSSARY.md`: the glossary is PRD §3.

## Before exploring, read these

- **Glossary:** §3 of `docs/initiative-intel-command-center/prd-intel-command-center/prd-intel-command-center.md`.
- **Decisions:** the architecture spine, AD-1~18, in `docs/initiative-intel-command-center/architecture-intel-command-center/architecture-intel-command-center.md`; then the initiative ticket's Constraints (C1~C10) and its `.memlog.md` decision lines.
- **`docs/adr/`:** lazily created by the first epic that needs a decision record beyond the spine. If it does not exist, proceed silently; don't flag its absence.

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the PRD §3 term as written. Don't drift to synonyms the glossary explicitly avoids (战线:战区:幕僚 = 1:1:1; a card's 搁置 is not a 幕僚's 归档; "角色" is UI copy only).

If the concept you need isn't in the glossary yet, that's a signal: either you're inventing language the project doesn't use (reconsider) or there's a real gap (extend PRD §3 first, then use the term).

## Flag conflicts

If your output contradicts an AD or the glossary, surface it explicitly rather than silently overriding:

> _Contradicts AD-11 (job types are a closed enum), but worth reopening because…_

If work must proceed anyway, record the override in the relevant `.memlog.md` and cite both IDs.
