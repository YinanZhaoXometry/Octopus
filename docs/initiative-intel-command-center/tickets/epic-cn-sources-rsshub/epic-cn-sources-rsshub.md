---
type: epic
title: "Phase2/E2：中文生态源（RSSHub 自托管）"
parent: initiative-intel-command-center
covers: ["R6"]
after: ["epic-embed-batch-backfill"]
refined: false
risk: medium
---

# Phase2/E2：中文生态源（RSSHub 自托管）

## Description

PRD §6.2 v2 项「中文生态信息源」闭合（spine Deferred 预留方案：RSSHub 自托管作为额外 fetcher 适配器接入 AD-3 端口）：

1. **compose 服务**——RSSHub 自托管（`profiles: ["cn"]` 按需启动，发布宿主 1200 端口），输出标准 RSS → 既有 RSS 管道零改动入流。
2. **SSRF 受控逃逸**——自托管 RSSHub 在 compose 内网/宿主环回，AD-8 私网拦截会拒；新增 `TRUSTED_FETCH_HOSTS`（逗号分隔 host:port **精确匹配**信任名单），名单内豁免私网判定，其余私网照旧 fail-closed。
3. env 双向闭环（AD-18④）登记 + State truth。

## Outcome

指挥官可在源管理页添加 `localhost:1200/<route>` 中文源（GitHub/知乎/公众号等 RSSHub 路由），中文情报进同一条评估流水线。

## Done when

- [ ] （refine 时落档）

## Boundaries

- 信任名单仅豁免私网判定，robots/UA/超时/ scheme 白名单全部照旧（AD-8 其余纪律不动）。
- Must not change：AD-6 URL 归一化单点；既有三种源 kind 行为。
- 不做：RSSHub 公共实例（不可靠）；源 kind 新枚举（RSSHub 输出即标准 RSS，无需新 kind）。

## Notes

- owner 授权自主推进；转接服务选型按推荐=自托管（确定性、私有、单机 compose 模式自洽）。
- requirements 于 refine 时落档。
