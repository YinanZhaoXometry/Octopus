# octopus — orchestrator.
# 三文件同步：.github/workflows/ci.yml 与 AGENTS.md Commands——改其一，三者同 commit。
set shell := ["bash", "-cu"]

# 一次性引导：冻结安装（lockfile 漂移即失败）。
setup:
    pnpm install --frozen-lockfile

# 开发模式：指挥台（Next dev）。
dev:
    pnpm exec next dev

# 后台服务：docker compose app+worker 双宿主共享 SQLite 卷。
up:
    docker compose up -d --build

# ALL gates, every stack。CI 跑同一步骤与顺序；首个失败即非零退出。
spec:
    pnpm exec tsc --noEmit
    pnpm exec vitest run
