---
type: epic
title: "Phase4/E11：磁盘水位守望 + 容器自启"
parent: initiative-intel-command-center
covers: ["R5"]
after: ["epic-admin-token-guard"]
refined: false
risk: low
---

# Phase4/E11：磁盘水位守望 + 容器自启

## Description

ENOSPC 事故（2026-11-25）产品化：app 内对 `DATABASE_PATH` 所在文件系统 `fs.statfs` 探水位，低于常量阈值（2GB）并入既有顶栏警示（R5 面源健康同位）；compose app/worker 补 `restart: unless-stopped`——宿主重启后栈自起，不再依赖 owner 手动 `just up`。

## Outcome

磁盘逼近满时顶栏可见（而非 daemon 崩了才知道）；宿主重启栈自动恢复。

## Done when

- [ ] statfs 低水位并入顶栏警示（阈值 2GB 常量；mock statfs 测试边界）。
- [ ] compose 双服务 `restart: unless-stopped`；`just up` 行为不变。
- [ ] `just spec` 全绿 + 起栈冒烟警示位正常。

## Boundaries

- 容器内 statfs 只见 VM 卷盘水位（宿主盘由 epic-18 doctor 管，两半合围）。
- 不做磁盘清理自动化、不做通知推送（警示位足够）。
