# 01: tracer bullet — 工具链 + Next 骨架 + 门最小闭环

**What to build:** 一条命令装好依赖、一条命令看到指挥台空壳、一条命令跑门全绿、CI 与门同序列。工具链从此钉死：任何会话、worktree、CI 用同一套 pnpm + Node 22。代码骨架按架构 spine 的 Structural Seed 起：四模块目录与 shared 三件就位，ports 四接口（LLM/embedding/fetcher/push）以纯类型面先立——无适配器、无调用点，留给后续 epic 填实现。

**Blocked by:** None (can start immediately)

**Status:** done 2026-11-24（phase/1-v1）

- [x] `just setup` 完成 frozen install（lockfile 无漂移）
- [x] `just dev` 起服务，浏览器打开指挥台空壳页（无样式要求）— next dev :3111 冒烟 200 + 壳文案
- [x] `just spec` 绿：vitest 至少一条冒烟 — 3 tests（骨架 + AD-18① + AD-18③）
- [x] CI workflow 与 `just spec` 同步骤同顺序；AGENTS.md Commands 同 commit 更新（三文件同步首次生效）
- [x] `.nvmrc` = 22.21.1；packageManager = pnpm@10.9.0；Docker 基镜像定为 node:22-slim（记录于 AGENTS.md Commands）
- [x] 骨架四模块（command/roles/pipeline/sources）+ shared（db/ports/platform）就位；ports 四接口类型面立
- [x] 架构测试①（模块边界）③（URL 归一化单点）以当前代码量下即绿的最小形态立起，失败消息带 AD 号与事故场景
