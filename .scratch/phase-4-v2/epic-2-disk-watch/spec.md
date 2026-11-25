---
type: spec
phase: phase-4-v2
epic: epic-2-disk-watch
board: docs/initiative-intel-command-center/tickets/epic-disk-watch/epic-disk-watch.md
spec: spec.md
status: ready-for-agent
created: 2026-11-25
---

# Spec — epic-17(E11) 磁盘水位守望 + 容器自启

Status: ready-for-agent (2026-11-25)
需求源：ENOSPC 事故（2026-11-25 memlog）、R5 警示面。owner 授权自主推进。

## Problem Statement

磁盘满击穿过整个栈（daemon/VM FS/容器全灭），且事前零信号；宿主重启后栈不自动恢复（无 restart 策略），依赖 owner 手动 `just up`。

## Solution

`/api/counts` 轮询端点加 `diskLow`：对 `DATABASE_PATH` 所在文件系统 `fs.statfs`（bavail×bsize=可用字节），低于常量 `DISK_LOW_WATER_BYTES`（2GB）为 true；statfs 失败不阻塞计数（降级 false）。顶栏摘要行复用 budgetPaused 警示同位显示「磁盘水位低」。compose 双服务补 `restart: unless-stopped`。

## User Stories

1. As 指挥官, I want 磁盘逼近满时顶栏直接看见, so that 不等 daemon 崩才知道（ENOSPC 不再无声）。
2. As 指挥官, I want 机器重启后栈自己起来, so that 不用记着手动 `just up`。

## Implementation Decisions

- 纯函数 `shared/platform/disk.ts`：`diskLowDecision(freeBytes, threshold = DISK_LOW_WATER_BYTES)` → `freeBytes < threshold`；常量 2×1024³。**边界：恰好等于阈值=不低**（报警留给真正 < 的时刻）。
- 判定放 counts 路由（IO 关注点），不进 deckState（DB 模块保持纯）；deckCounts 形状零改动。
- statfs 目标=容器内 `DATABASE_PATH` 目录（VM 卷盘水位=容器致命条件）；宿主盘水位归 epic-18 doctor 管（两半合围，边界写进 epic）。
- restart: unless-stopped（非 always——显式 `docker compose stop` 依旧保持停止，owner 意图优先）。

## Testing Decisions

- `tests/diskWatch.test.ts`：diskLowDecision 边界矩阵（0/阈-1/恰阈/阈+1/巨量/自定义阈值）。
- 路由薄壳（deckCounts + statfs 接线）不另测；顶栏显示靠 typecheck+build（既有先例）。

## Out of Scope

- 宿主盘守望（epic-18）；磁盘清理自动化；推送通知磁盘告警；worker 侧检查（app counts 已覆盖轮询面）。

## Further Notes

- 真栈冒烟：counts 响应含 diskLow=false（当前 55G 空余）；宿主重启自愈留 owner 日常验证（restart 策略声明式生效）。
