---
type: epic
title: "Phase3/E8：自定义快捷操作执行"
parent: initiative-intel-command-center
covers: ["R2"]
after: ["epic-pwa-mobile"]
refined: true
risk: medium
---

# Phase3/E8：自定义快捷操作执行

## Description

FR-6 v2 闭合（「自定义快捷操作 v2 才执行」）：quick_action_results 新表（UK item+role+action）；执行面按 chief 先例——roles 模块同步 LLM（回执缓存重跑免费、usage_log caller=meta 计量）+ 幕僚上下文；卡片快捷操作 chips 从纯展示变可点执行、结果内联展开、一键存为收藏备注（打通行动闭环）。

## Outcome

「生成试用清单」一键出结果——卡片从「看」升级为「用」，战线→行动闭环落地。

## Done when

- [ ] 迁移 0010：quick_action_results（UK item+role+action，幂等）。
- [ ] 执行面：结果即缓存（二次执行零 LLM）、usage caller=meta 带 role_id、无 LLM 明确报错、writer 断言 ② 绿（roles 域新表）。
- [ ] 卡片 chips 可点执行 + 结果内联展开 + 「存收藏备注」（PATCH favorites 打通 epic-12）；`just spec` 全绿。

## Boundaries

- AD-5 释疑行：quick_action_results 写者 = roles 模块（chief 先例：LLM 生成面），memlog 开题行即凭。
- Must not change：评估流水线/判据链；回执与预算计量语义（AD-7）。

## Notes

- owner 授权自主推进（第三批）。
- refine 走 nz 工程链（2026-11-25，自主模式）：同步 LLM（chief 先例，无超时 job 化）；结果表自身即缓存（无回执）；输出自由文本（无 Zod——非结构化产物）；无 LLM_API_KEY → 503 同 chief。
- spec — `../../../../.scratch/phase-3-v2/epic-2-quick-action-execution/spec.md`
