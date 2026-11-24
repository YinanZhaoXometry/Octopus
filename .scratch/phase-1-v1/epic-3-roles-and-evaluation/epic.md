---
type: epic-execution
phase: phase-1-v1
epic: epic-3-roles-and-evaluation
scope: 后半（Wave 2）
board: docs/initiative-intel-command-center/tickets/epic-roles-and-evaluation/epic-roles-and-evaluation.md
spec: spec-half2.md
branch: phase/1-v1/epic-3-roles-and-evaluation
worktree: ../octopus-phase-1-epic-3
created: 2026-11-24
---

# epic-3 后半 评估引擎 — 切片看板

前半已收（见 git 历史与 memlog 2026-11-24 前半行）。后半串行链：

| # | 票 | 阻塞于 | 交付 | 状态 |
| --- | --- | --- | --- | --- |
| 4 | evaluations/回执表 + 组装器 + 粗筛 + 预算护栏 | — | evaluations(state/origin/prompt_version UK upsert)、llm_receipts（pending/completed/unknown/failed）、组装器（数据位截断/Zod/粗筛 filtered）、预算检查（LOCAL_TZ 日窗） | ✅ |
| 5 | evaluate.item/backfill + 重采样 + fan-out + 白盒按钮 | 4 | realtime fan-out（活跃幕僚×新 items）、重采样 RS、回执复用零成本、Backfill 24h 幂等原子、白盒 Backfill 按钮 API、金标扫描工具 | ✅ |

前半切片表归档于 git 历史（本文件 Wave 1 版本）。

**后半收口（2026-11-24）**：2/2 票 ✅，64 tests。金标工具交付（scripts/golden-scan.ts），**实际校准挂起至 LLM key 就位**（壳收尾项按 spec 约定勾工具面，memlog 有行）。
