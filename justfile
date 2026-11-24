# octopus — orchestrator.
# 三文件同步：.github/workflows/ci.yml 与 AGENTS.md Commands——改其一，三者同 commit。
set shell := ["bash", "-cu"]

# 一次性引导：冻结安装（lockfile 漂移即失败）。
setup:
    pnpm install --frozen-lockfile

# 开发模式：指挥台（Next dev）。
dev:
    pnpm exec next dev

# 后台服务：docker compose app+worker。接线于票 06（epic-1）。
up:
    @echo "up: 尚未接线 — compose 随 epic-1 票 06 落地" >&2; exit 1

# ALL gates, every stack。CI 跑同一步骤与顺序；首个失败即非零退出。
spec:
    pnpm exec vitest run
