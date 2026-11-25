# 01: quick_action_results + 执行面 + 卡片 chips

**What to build:** 点卡片快捷操作 chips → 幕僚按条情生成结果（持久化、复用免费）→ 内联展开 → 一键存收藏备注。token 进台账，writer 域释疑落地。

**Blocked by:** None

**Status:** ready-for-agent

- [ ] 迁移 0010（UK item+role+action 幂等）
- [ ] runQuickAction：首执行落表+usage（caller=meta 带 role_id）/二次 cached 零 LLM/无 llm 与缺行显式报错
- [ ] 架构 ② OWNERSHIP roles 域加 quick_action_results（注释标释疑）
- [ ] POST/GET /api/quick-action；CardView chips+结果内联+「存收藏备注」
- [ ] `just spec` 全绿
