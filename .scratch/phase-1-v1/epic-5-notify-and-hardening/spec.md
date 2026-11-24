---
type: spec
phase: phase-1-v1
epic: epic-5-notify-and-hardening
board: docs/initiative-intel-command-center/tickets/epic-notify-and-hardening/epic-notify-and-hardening.md
spec: spec.md
status: ready-for-agent
created: 2026-11-24
---

# Spec — epic-5 推送与收尾加固

Status: ready-for-agent (2026-11-24)
需求源：R8（FR-25/26）、C4（90 天保留）、FR-22（手动重评）、R8 SM 计量；通知判据 AD-13 为唯一权威。

## Problem Statement

高优情报只在指挥台可见——人不在屏幕前就错过；旧正文无限堆积；评估失败的卡片没有重评入口；SM 信号没有取数面。

## Solution

评估 realtime≥4 触发通知阶段（AD-13 判据）：Web Push 首达推一次（深链落战区）、免打扰静默记账不补推；retention.sweep 每日清 90 天未收藏正文；卡片待处理段手动重评；SM 计量脚本；设置页免打扰窗口。

## User Stories

1. As 指挥官, I want 高优首达推一次到浏览器（标题=幕僚名、正文=action_note、点击跳战区）, so that 人不在屏前也不漏（FR-25）。
2. As 指挥官, I want 免打扰窗口（默认 23:00–08:00，LOCAL_TZ）静默不补推、角标保留, so that 睡觉不被轰炸（FR-26）。
3. As 指挥官, I want 未收藏情报正文 90 天自动清理（标题/评估/配置/收藏永久保留）, so that 本地库不无限膨胀（C4）。
4. As 指挥官, I want 待处理卡片可手动重评, so that 失败可救、重评免费（回执命中）（FR-22）。
5. As 指挥官, I want 设置页改免打扰窗口, so that 窗口随作息（FR-26）。
6. As 指挥官, I want SM 计量取数脚本, so that 成功信号可量化（PRD §8）。

## Implementation Decisions

- **notifications 表**（pipeline 写，AD-13）：(item_id, role_id) UK =「已推」唯一判据；origin ∈ pushed|dnd；pushed_at。
- **push_subscriptions 表**（command 写，订阅注册面；pipeline 只读）：endpoint UK、p256dh、auth。新表不在 AD-5 清单——写者归属按域常（用户设备注册=配置面），memlog 记释疑行。
- **push 端口**（AD-3）：web-push 适配器；无 `VAPID_PUBLIC_KEY/PRIVATE_KEY` → 工厂 null，通知阶段只记日志不写 notifications 行（推送恢复后仅对新评估生效——AD-13「新评估」语义使旧项不补推）。payload url = `PUBLIC_BASE_URL/?theater=<role_id>&item=<item_id>`（深链，deck 已有定位高亮）。
- **notify 触发**（evaluate.item realtime 内，scored≥4 时）：判据链 = origin=realtime ∧ 无 sent 行 ∧ 幕僚活跃 ∧ 免打扰窗口判定；窗口外 send → pushed；窗口内 → dnd 行（静默即记账，不补推 FR-26）；backfill/低分/失败 全不进（AD-13/FR-14）。
- **免打扰窗口**：preferences key `dnd`（默认 `23:00-08:00`，跨午夜；LOCAL_TZ 小时判定）；设置页可改（校验格式 HH:MM-HH:MM）。
- **retention.sweep**：worker 每日自产（dedupe `retention:<LOCAL_TZ 日期>`）；清理 `created_at < now-90d` 且未收藏的 items.body_clean 与其 raw_entries.body_text——标题/评估/配置/收藏永久保留（C4）。
- **手动重评**：POST /api/re-evaluate → 新 dedupe `eval:<item>:<role>:reval:<epoch分钟>` 入队（回执 completed 复用→免费；failed/unknown→重发，AD-7 最坏多付一次）；deck 待处理段按钮。
- **SW 订阅**：public/sw.js（push 事件 → notificationClick → 打开 payload.url）+ /api/push/public-key + /api/push/subscribe（无 key → 明确 503）；deck 注册（Notification.requestPermission 由浏览器流程管）。
- **SM 脚本**：scripts/sm-metrics.ts → SM-2（连续活跃战区）、SM-3（幕僚保存→首条高优 ≤30min）、SM-5（月新增幕僚）；SM-1/SM-4 打印自报提示。取数只读。
- **不做的**：多推送渠道（v2，port 已留位）；设置页其余项（预算表=counts 已有、主题=shadcn 默认暗）。

## Testing Decisions

- 缝 A + fake push 端口：判据链全路径（pushed/dnd/skip 各分支）、dnd 跨午夜、retention 90 天三态、手动重评 dedupe 独立。
- 真网冒烟：无 VAPID → 日志明确跳过不写行（预期路径）；有 key 需指挥官浏览器订阅验证。

## Out of Scope

- 多渠道推送、TG/Bark（v2）；iOS/移动端（v2）；主题切换；预算表页（counts 已供数）。

## Further Notes

- env 净增：`VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `PUBLIC_BASE_URL`（模板+State truth 同 commit）。
- 金标实际校准仍挂起（key）；本 epic 完成 = Phase 1 全 epic 代码面收官，Done-when 核验在票 3。
