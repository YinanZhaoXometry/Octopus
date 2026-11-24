---
type: epic-execution
phase: phase-1-v1
epic: epic-3-roles-and-evaluation
board: docs/initiative-intel-command-center/tickets/epic-roles-and-evaluation/epic-roles-and-evaluation.md
spec: spec.md
branch: phase/1-v1/epic-3-roles-and-evaluation
worktree: ../octopus-phase-1-epic-3
scope: 前半（Wave 1 泳道 B）
created: 2026-11-24
---

# epic-3 前半 幕僚工厂 — 切片看板

规则同 epic-1/2。串行链；后半（评估引擎）属 Wave 2，另行开票。

## 切片表

| # | 票 | 阻塞于 | 交付 | 状态 |
| --- | --- | --- | --- | --- |
| 1 | roles schema + 编译器单点 + 热键分配 | — | 迁移（AD-9 全字段+部分唯一索引）、compilePrompt 纯函数+版本哈希、分配/释放/重取 | ✅ |
| 2 | LLM 适配器 + 参谋长契约 | 1 | deepseek 适配器（无 key null）、Zod 契约+重试一次、usage_log caller=meta | ✅ |
| 3 | roles API + 管理页 + 白盒抽屉 | 2 | 两字段创建→参谋长/手动起草→白盒双视图同源→保存生效；归档/恢复；热键展示 | ✅ |

**前半收口（2026-11-24）**：3/3 票 ✅。冒烟：/roles 页、PUT 无 key 503 明确失败（带手动起草指引）、手动草稿 POST 保存即生效（热键自动=1）。后半（评估引擎/粗筛/Backfill/金标）属 Wave 2。
