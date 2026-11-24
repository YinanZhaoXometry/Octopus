---
type: epic
title: "摄取流水线：真实情报入库"
parent: initiative-intel-command-center
covers: ["R5", "R6"]
after: ["epic-platform-baseline"]
refined: true
risk: medium
---

# 摄取流水线：真实情报入库

## Description

端到端摄取：添加真实 RSS/HN 订阅后，抓取 → 清洗（readability）→ URL 规范化去重 → embedding 聚合（sqlite-vec，多源并入不换 item id）落 items 表；旧档 48h 准入（AD-17）防历史淹没；源管理页 CRUD/暂停、健康度（source_health 独立表）与顶栏警示。arXiv 适配器同契约收尾。**首个可摸 demo：真实订阅进、items 出。**

## Outcome

指挥官添加自己的真实订阅后，数据库里出现干净、去重、聚合并遵守旧档准入的情报——评估引擎（epic-3）有真米下锅。

## Done when

- [ ] RSS + HN 两类适配器产出 raw_entries，URL 去重幂等（同 URL 重抓零副作用）。
- [ ] 聚合：多源同事件并为一 item（身份稳定），embedding 2048d 落库，canonical=最早来源。
- [ ] AD-17 生效：发现距发布 >48h 的条目归档不进评估队列；新源首导不回灌。
- [ ] 源管理页：增删改/暂停（删源不删情报）、健康度呼吸点、连续 ≥5 失败标记+成功解除、顶栏警示计数。
- [ ] robots/频率/SSRF 边界（AD-8）在 fetcher port 落地。
- [ ] arXiv 适配器按同契约接入。

## Boundaries

- 不做评估与幕僚（epic-3）；不做卡片渲染与角标 UI（epic-4，顶栏警示计数端点除外）。
- Must not change：AD-6 归一化单点、AD-14 聚合身份稳定、AD-17 旧档准入。
- Touch point：`sqlite-vec` 虚拟表 DDL（排除于 drizzle-kit push）——owner: 本 epic；`sources` 模块（纯配置面）+ pipeline 抓取/聚合阶段。

## References

- parent — `../../initiative-intel-command-center.md`（R5、R6）
- architecture — `../../architecture-intel-command-center/architecture-intel-command-center.md`（AD-1/5/6/8/11/14/17、Structural Seed ERD）
- prd — `../../prd-intel-command-center/prd-intel-command-center.md`（FR-15~20、§2.3 UJ-1 edge）
- ux — `../../ux-intel-command-center/EXPERIENCE.md`（源健康行/源失健 Flow 5/空态）
- spec — `../../../../.scratch/phase-1-v1/epic-2-ingest-pipeline/spec.md`（**refine 产物 2026-11-24**：grill 四问全按推荐——种子仅 HN RSS / 无 key 聚合降级 1:1 / fixture 端口注入测试缝 / shadcn 本票引入；技术定夺含表域落点、退避公式、清洗深度 Deferred 全文抓取、回执层让给 epic-3）

## Notes

- 并行提示：**Wave 1 泳道 A**，与泳道 B（epic-3 前半 roles 模块）、泳道 C（epic-4 前半 UI 骨架）可并行——契约已由 spine 定死（schema/ports/AD），互不需等待。
- requirements 已于 2026-11-24 由 `/to-spec` 落档（见 References spec；refine 走 nz 工程链，grill 四问 owner 全按推荐，memlog 有行）。
