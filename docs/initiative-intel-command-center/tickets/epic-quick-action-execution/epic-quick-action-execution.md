---
type: epic
title: "Phase3/E8：自定义快捷操作执行"
parent: initiative-intel-command-center
covers: ["R2"]
after: ["epic-pwa-mobile"]
refined: false
risk: medium
---

# Phase3/E8：自定义快捷操作执行

## Description

FR-6 v2 闭合（「自定义快捷操作 v2 才执行」）：quick_action_results 新表（UK item+role+action）；执行面按 chief 先例——roles 模块同步 LLM（回执缓存重跑免费、usage_log caller=meta 计量）+ 幕僚上下文；卡片快捷操作 chips 从纯展示变可点执行、结果内联展开、一键存为收藏备注（打通行动闭环）。

## Outcome

「生成试用清单」一键出结果——卡片从「看」升级为「用」，战线→行动闭环落地。

## Done when

- [ ] （refine 时落档）

## Boundaries

- AD-5 释疑行：quick_action_results 写者 = roles 模块（chief 先例：LLM 生成面），memlog 开题行即凭。
- Must not change：评估流水线/判据链；回执与预算计量语义（AD-7）。

## Notes

- owner 授权自主推进（第三批）。requirements 于 refine 时落档。
