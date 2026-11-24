---
type: epic
title: "推送与收尾加固"
parent: initiative-intel-command-center
covers: ["R8"]
after: ["epic-command-deck"]
refined: true
risk: low
---

# 推送与收尾加固

## Description

系统学会"主动找指挥官"：notifications(item, role) 判据 + Web Push（首达推一次，标题幕僚名/正文 action_note/点击深链落战区定位高亮）；免打扰窗口（静默=记 origin=dnd 不发送不补推）；90 天正文保留任务（favorites/评估/配置豁免）；SM 计量取数与全系统 Done when 核验收尾。

## Outcome

指挥官不在台前时关键情报主动到达；心态从"怕漏"变"该来的都会来"（JTBD-4）。

## Done when

- [x] 首达推一次：同 (item,role) 只推一次（含免打扰记账语义）；推送点击深链 `?theater=&item=` 落战区并高亮 2s。
- [x] 免打扰窗口（preferences + LOCAL_TZ 折算）内零发送、零补推、角标照常。
- [x] retention.sweep：未收藏正文 90 天清理，评估/配置/收藏永久保留。
- [x] SM 取数端点/脚本（时长自报、战区活跃、新幕僚时长、微调次数、幕僚新增）——counter-metrics 不做优化目标。
- [x] 端到端冒烟：UJ-1→5 全旅程 + compose 重启恢复（租约回收验证）。

## Boundaries

- 多推送渠道（TG/Bark/邮件）= PRD v2（push port 已留位）；不做移动适配。
- Must not change：AD-13 通知幂等判据；SM-C1~3 反指标纪律。
- Touch point：pipeline 通知阶段 + push port + command 深链路由；`notifications` 表（pipeline 写）。

## References

- spec — `../../../../.scratch/phase-1-v1/epic-5-notify-and-hardening/spec.md`（**refine 产物 2026-11-24**：判据链/免打扰记账/retention/手动重评/SM 脚本全定夺）

- parent — `../../initiative-intel-command-center.md`（R8、Done when 全项、C4 保留策略）
- architecture — `../../architecture-intel-command-center/architecture-intel-command-center.md`（AD-5/11/13、retention job）
- prd — `../../prd-intel-command-center/prd-intel-command-center.md`（FR-25~26、§8 SM/SM-C）
- ux — `../../ux-intel-command-center/EXPERIENCE.md`（Flow 4 推送深链、免打扰状态）

## Notes

- 并行提示：**Wave 3**（串行收口）；其中 SM 取数与 retention sweep 两个故事可在 epic-4 进行期间提前并行（不依赖指挥台表面）——refine 时可选。
- requirements 于 refine 时落档。
