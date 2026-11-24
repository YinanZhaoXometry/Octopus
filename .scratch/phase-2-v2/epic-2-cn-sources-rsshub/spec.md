---
type: spec
phase: phase-2-v2
epic: epic-2-cn-sources-rsshub
board: docs/initiative-intel-command-center/tickets/epic-cn-sources-rsshub/epic-cn-sources-rsshub.md
spec: spec.md
status: ready-for-agent
created: 2026-11-25
---

# Spec — epic-8(E2) 中文生态源（RSSHub 自托管）

Status: ready-for-agent (2026-11-25)
需求源：PRD §6.2 v2 项「中文生态信息源」+ spine Deferred「RSSHub 自托管（额外 fetcher 适配器接 AD-3 端口）」。owner 授权自主推进；转接选型按推荐=自托管（确定性/私有/单机 compose 模式自洽）。

## Problem Statement

v1 源只有英文生态（HN 等）——151 条评分 0 高优有一部分是内容不对味；指挥官的真实信息需求含中文生态（GitHub 项目动态/技术社区/公众号等）。RSSHub 把这些源统一成标准 RSS，但自托管实例落在 compose 内网/宿主环回——被 AD-8 SSRF 私网拦截挡在门外。

## Solution

compose 按需（profile `cn`）自托管 RSSHub 发布宿主 1200；fetcher 加 `TRUSTED_FETCH_HOSTS` 精确信任名单豁免私网判定；中文源以 `http://localhost:1200/<route>` 形式进既有源管理页 → 同一条抓取/聚合/评估流水线。

## User Stories

1. As 指挥官, I want 一条命令启动自托管 RSSHub（`just up-cn`）, so that 中文生态源可自助添加、不依赖公共实例（PRD §6.2）。
2. As 指挥官, I want 源管理页直接加 `localhost:1200/<route>` 源, so that 中文情报走同一条抓取→全文→聚合→评估管道（R6）。
3. As 指挥官, I want 信任名单只对列出的精确 host:port 生效, so that SSRF 防御面不被开洞（AD-8 纪律）。
4. As 指挥官, I want 不启动 RSSHub 时系统行为完全不变, so that profile 是纯增量（零回归）。

## Implementation Decisions

- **compose**：`rsshub` 服务（`image: diygod/rsshub`，`profiles: ["cn"]`，发布 `1200:1200`，不参与 build）；justfile 加 `up-cn` recipe（`docker compose --profile cn up -d`）。默认 `just up` 行为不变。
- **SSRF 信任名单**：fetcher 适配器读 `TRUSTED_FETCH_HOSTS`（逗号分隔 `host` 或 `host:port`；URL 的 hostname+有效端口 **精确匹配**（无端口条目匹配该 host 的 80/443 默认端口），不做子串/通配）。命中 → 跳过私网判定；robots/UA/超时/scheme 白名单**全部照旧**。名单外私网/环回照旧 fail-closed。
- **零 schema/零 kind 变更**：RSSHub 输出即标准 RSS/Atom，sources 表照旧；`parseFeed` 三种 kind 同走 RSS 解析（feeds.ts 既有注释明确此预留）。
- **env**：`TRUSTED_FETCH_HOSTS`（④双向闭环：适配器读值 + .env.example 带语义注释）+ AGENTS.md State truth 登记 + Gotchas 使用说明（启动 profile、加源示例、配额与 429 现状关联）。
- **fetch 间隔纪律不变**：RSSHub 源与 HN 源同走 30 分钟轮询 + 退避（FR-17/18）。

## Testing Decisions

- 缝 A 既有 fetcher fixture server 模式：信任名单命中（127.0.0.1 精确端口）→ 正常 fetch 成功；未列私网 → 仍拒（零请求证明）；精确匹配（列 `127.0.0.1:1200`，fetch `:1201` → 仍拒）；robots 对信任 host 照常生效；④闭环既有断言自动覆盖新 env。
- compose/justfile 改动人工冒烟（`--profile cn` 起停）。

## Out of Scope

- RSSHub 公共实例；新源 kind；RSSHub 的 redis/cache 配置调优（镜像默认）；其他中文源形态（直接 RSS 站点本来就加得进来）。

## Further Notes

- owner 授权自主推进（2026-11-25），转接选型与名单机制按推荐，memlog 可推翻。
- RSSHub 大镜像（~1GB）按 profile 拉取，默认 `just up` 不受影响。
