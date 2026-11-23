# Domain

Before exploring an area: read the glossary, then that area's decision
records. Use the glossary's terms verbatim in code, docs, and tickets.

Glossary authority (audit 2026-11-23): **PRD §3**
`docs/initiative-intel-command-center/prd-intel-command-center/prd-intel-command-center.md`
（战线:战区:幕僚=1:1:1、搁置≠归档、"角色"仅界面文案——票据 C10 纪律）。
`GLOSSARY.md`（repo root）不再懒创建；如未来某域词汇超出 PRD 范围，先扩 PRD
§3 再用词。

Decision records, reading order:
1. 架构 spine AD-1~18（含 AIHOT 采纳注记）：
   `docs/initiative-intel-command-center/architecture-intel-command-center/architecture-intel-command-center.md`
2. initiative 票据 Constraints（C1~C10）与 `.memlog.md` 决策行
3. `docs/adr/` — 领域建模 ADR，懒创建（首个需要它的 epic 起建）

Flag conflicts explicitly — e.g. a ticket contradicting an AD or the
glossary is surfaced, never silently overridden. If work must proceed
anyway, record the override in the epic's memlog and cite both IDs
（BMAD Update 模式同步上游文档，防漂移）。

