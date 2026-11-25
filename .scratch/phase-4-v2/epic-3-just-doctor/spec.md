---
type: spec
phase: phase-4-v2
epic: epic-3-just-doctor
board: docs/initiative-intel-command-center/tickets/epic-just-doctor/epic-just-doctor.md
spec: spec.md
status: ready-for-agent
created: 2026-11-25
---

# Spec — epic-18(E12) just doctor 宿主体检

Status: ready-for-agent (2026-11-25)
需求源：Gotchas 历次教训（:3000 冒名/ENOSPC/WAL 部分快照/配额静默降级）。owner 授权自主推进。

## Problem Statement

「栈现在健康吗」要靠记忆逐步手查（lsof 监听者身份、df 水位、卷库完整性、备份新鲜度、null 向量、env 在场）——每次事故后才想起查某项。

## Solution

`just doctor`：纯 bash + docker exec（绕宿主 node ABI quirk），逐项 ✓/⚠/✗ 输出一句话语义；致命项非零退出。诊断不修复。

## Checks（✗=非零退出；⚠=提示；·=信息）

1. ✗ docker daemon 可达性（colima 死=一切免谈）
2. ⚠ `:3000` 监听者身份——colima/docker 转发 ✓；其它进程（残留 next-server 类）⚠ 带杀之指引（Gotcha：吃流量写错库）
3. ✗/⚠ 宿主盘 df 水位：<1GB ✗（ENOSPC 重灾区）、<5GB ⚠
4. ✗ 卷库 quick_check（独立容器只读探活——栈停着也能查）：fail ✗；顺带 rows（items/roles/evaluations/null_vec）
5. null_vec>0 → ⚠ 提示配额/reembed（信息性数值）
6. ✗/⚠ 备份新鲜度（卷内 backups/ 最新 octopus-YYYY-MM-DD.db）：缺失或 >7 天 ✗；非今日 ⚠
7. · env 在场性（只读键名）：LLM/EMBEDDING/VAPID/BARK/TELEGRAM/SMTP/TRUSTED_FETCH_HOSTS/ADMIN_TOKEN
8. · golden 标注提醒（data/golden 空=Q1 阈值数据还欠着）

## Implementation Decisions

- 卷侧检查用 `docker run --rm -v octopus_octopus-data:/vol:ro --entrypoint node octopus-worker:latest`（自带 better-sqlite3；不依赖栈在跑）。
- 宿主 date 运算用 BSD date（macOS）。
- 不进 CI（宿主语境）；AGENTS.md Commands 三文件同步同 commit（CI 文件无命令清单可同步）。

## Testing Decisions

- 真栈实跑全项冒烟（当前状态应为全 ✓ + 少量 ·）；✗ 路径靠 kill 场景人工验证不自动化（诊断脚本，无业务逻辑）。

## Out of Scope

- 自动修复；容器内 VM 盘水位（epic-17 已守）；性能压测。

## Further Notes

- 输出面向 owner 日常冒烟/验收前一键体检；与 AGENTS.md 各 Gotcha 一一对应。
