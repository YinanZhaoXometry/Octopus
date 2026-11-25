---
type: epic
title: "Phase4/E12：just doctor 宿主体检"
parent: initiative-intel-command-center
covers: []
after: ["epic-disk-watch"]
refined: false
risk: low
---

# Phase4/E12：just doctor 宿主体检

## Description

Gotchas 历次教训产品化成一条命令：`:3000` 监听者身份（残留 next-server / colima mux 辨识）、宿主 df 水位、colima/daemon 活性、卷库 quick_check（docker exec worker 容器内 better-sqlite3 只读）、备份新鲜度（backups/ 最新日期）、null 向量占比、env 在场性（LLM/embedding/通道/golden 提醒）。逐项 ✓/⚠/✗ 输出；致命项（daemon 死/库坏/备份超期）非零退出。

## Outcome

`just doctor` 一条命令回答「栈现在健康吗」，冒烟/验收前的机械检查不再靠记忆。

## Done when

- [ ] justfile doctor recipe：上述检查逐项跑通，输出含状态符号与一句话语义。
- [ ] 致命项非零退出（daemon 不可达/quick_check fail/备份 >7 天缺）；警告项只标 ⚠。
- [ ] AGENTS.md Commands 三文件同步同 commit；真实栈上跑一遍全 ✓ 冒烟。

## Boundaries

- 纯 bash + docker exec（宿主 node/pnpm ABI quirks 绕开）；不进 CI（CI 无宿主 docker 语境）。
- 不自动修复（只诊断报状态）；不做读写压测。
