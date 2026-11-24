---
type: epic
title: "平台基线：单仓双宿主跑起来"
parent: initiative-intel-command-center
covers: []
after: []
refined: true
risk: medium
---

# 平台基线：单仓双宿主跑起来

## Description

一切的地基。docker compose up 后：app 服务（Next 16 App Router）出指挥台空壳与心跳端点；worker 服务（同镜像 entry=worker）node-cron 心跳并原子领取空 job；SQLite（WAL）迁移基座与 job 机制（AD-11/12）就位；架构测试五断言（AD-18）进 `just spec`。遵循 AGENTS.md 仓库契约：三文件同步、State truth 登记。

## Outcome

后续所有 epic 在一个"compose 一键起、边界有测试守、凭证全 env"的基座上开工，无人需要再碰基础设施决策。

## Done when

- [x] `docker compose up` 起 app+worker 双服务，心跳端点与 worker 日志可见。（2026-11-24 人工冒烟：heartbeat 三方绿、worker boot+分钟边界 tick）
- [x] jobs 表机制可用：原子领取（UPDATE…RETURNING）、租约 10min 回收、dedupe_key 幂等、闭合类型枚举。（缝 A 五行为测试）
- [x] 架构测试五断言绿：模块边界 / AD-5 表域写者 / URL 归一化单点 / env 双向闭环 / jobs.type 枚举。（①③④⑤落地；②随代码增长收紧——当前无业务表写者，扫描空转通过）
- [x] `just setup/dev/up/spec` 接线，CI（.github/workflows）与 AGENTS.md 同步更新（三文件同步规则）。（CI 生效于票 07 push）
- [x] State truth 登记进 AGENTS.md（env 清单见 spine Conventions）。

## Boundaries

- Must not change：spine AD-1~18 的任何一条；AGENTS.md 既有仓库契约。
- 不做任何业务功能（抓取/评估/界面均属后续 epic）。
- Touch point：`justfile` / `.github/workflows/ci.yml` / `AGENTS.md`（Commands 与 State truth 节）——owner: 本 epic；`src/shared/db` schema 基座与 `src/shared/ports` 接口面——owner: 本 epic（业务实现在后续 epic 填充）。

## References

- parent — `../../initiative-intel-command-center.md`（Requirements R1~R8、Constraints C5/C7）
- architecture — `../../architecture-intel-command-center/architecture-intel-command-center.md`（范式、AD-11/12/16/18、Conventions、Structural Seed、Stack）
- prd — `../../prd-intel-command-center/prd-intel-command-center.md`（§7 平台/可靠性约束）
- spec — `../../../../.scratch/phase-1-v1/epic-1-platform-baseline/spec.md`（**refine 产物 2026-11-24，承载本 epic 的 Requirements 与技术定夺**：工具链定档、测试接缝两条、platform.heartbeat 入枚举、迁移基座、GitHub 私有仓收尾）

## Notes

- 并行提示：本 epic 是唯一不可并行的串行波（Wave 0），完成后开启三条泳道。
- requirements 已于 2026-11-24 由 `/to-spec` 落档（见 References spec；refine 走 nz 工程链，grill 决策 owner 逐条确认，memlog 有行）。
