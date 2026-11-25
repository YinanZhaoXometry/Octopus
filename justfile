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

# 中文生态源：另起自托管 RSSHub（profile cn，宿主 1200）。默认 up 不含它。
up-cn:
    docker compose --profile cn up -d

# ALL gates, every stack。CI 跑同一步骤与顺序；首个失败即非零退出。
spec:
    pnpm exec tsc --noEmit
    pnpm exec vitest run

# 手动立即备份一次（与 worker 每日自产 platform.backup 同一路径；DB 同目录 backups/ 保留 7 份）。
backup:
    pnpm exec tsx scripts/backup-now.ts

    # 宿主栈体检（epic-18）：daemon/:3000 监听者/盘水位/卷库完整性/备份新鲜度/env 在场逐项 ✓/⚠/✗；✗ 非零退出。诊断不修复。
doctor:
    bash scripts/doctor.sh
