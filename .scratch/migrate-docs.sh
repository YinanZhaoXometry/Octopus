#!/usr/bin/env bash
# 2026-11-23 文档之家迁移：_bmad-output/ → docs/（declared home per nz-setup-dev-workflow；
# owner ruling：BMAD 运行树路径耦合，单棵 initiative 树整体迁移，内部相对链接不变）
# 在 octopus 仓库根执行；幂等（已迁移则跳过）。新会话第一件事：先跑本脚本再提交。
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== migrate: _bmad-output → docs =="
if [ -d _bmad-output/initiative-intel-command-center ]; then
  mv _bmad-output/initiative-intel-command-center docs/initiative-intel-command-center
  rmdir _bmad-output 2>/dev/null || echo "note: _bmad-output 残留其他内容，人工检查"
else
  echo "skip: 已迁移"
fi

echo "== stale-reference check（除 memlog 审计行外应为空）=="
grep -rn "_bmad-output" --include="*.md" --include="*.toml" . \
  | grep -v "/.memlog.md" | grep -v "^\./_bmad/" || echo "clean"

echo "== gates =="
just spec
echo "迁移完成。接着提交：见 AGENTS/记忆 HANDOFF（git add AGENTS.md justfile _bmad prototype docs .scratch）"
