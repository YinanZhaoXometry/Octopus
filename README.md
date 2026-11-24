# octopus

个人情报指挥中心 (Intel Command Center)：单用户、自部署的情报系统。后台流水线持续抓取、清洗、聚合多源信息，一组自定义的 AI 幕僚按人生战线并行评分与批注；指挥官在战区之间纯手动切换，只看高优情报与行动建议。

Status: **Phase 1 已收官**（2026-11-24）——五 epic 代码面全部落地：摄取流水线、幕僚工厂+评估引擎、指挥台、推送与加固。全门 `just spec`（tsc + vitest 74 tests），CI 每次合并绿。跑起来需要三个 key（`cp .env.example .env`）：LLM_API_KEY / EMBEDDING_API_KEY / VAPID_*（都有兜底路径，不配也能跑）。规划链与决策审计在 `docs/`。

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) first: planning-doc reading order, environment setup, the per-session workflow, and current state.

## Structure

Annotated directory map: [docs/project-structure.md](docs/project-structure.md). Hard constraints and conventions: [AGENTS.md](AGENTS.md).
