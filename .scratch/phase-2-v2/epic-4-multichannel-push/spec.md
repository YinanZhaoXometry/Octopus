---
type: spec
phase: phase-2-v2
epic: epic-4-multichannel-push
board: docs/initiative-intel-command-center/tickets/epic-multichannel-push/epic-multichannel-push.md
spec: spec.md
status: ready-for-agent
created: 2026-11-25
---

# Spec — epic-10(E4) 多推送渠道（Bark+Telegram）

Status: ready-for-agent (2026-11-25)
需求源：PRD §6.2（Telegram Bot / Bark / 邮件推送渠道 v2，架构留多渠道位）、AD-13（通知判据）、AD-3（端口）。owner 授权自主推进；邮件渠道延后（memlog 开题行有理由）。

## Problem Statement

推送通道只有 Web Push（浏览器订阅）——人不在电脑前时，手机收不到任何高优情报。中国生态下 Bark（iOS 原生）与 Telegram 是最贴合的两个补充面。

## Solution

PushPort 加 `name` 字段（webpush/bark/telegram）；新增 Bark 与 Telegram 适配器（env 缺项 → 工厂 null）；通知发送面从「单 webpush + 订阅循环」泛化为**通道数组**——判据链与记账语义零改动。

## User Stories

1. As 指挥官, I want 配置 Bark 后高优情报推到手机, so that 人不在台前也能秒达（R8/FR-25）。
2. As 指挥官, I want 配置 Telegram Bot 后高优情报进我的 TG, so that 与既有聊天流合并。
3. As 指挥官, I want 两个通道都不配置时行为与今天完全一致, so that 零回归（零通道不烧首达）。
4. As 指挥官, I want 一个通道挂掉不影响另一个, so that 到达面不因单点失效。

## Implementation Decisions

- **PushPort 形状细化**（AD-3 端口内调整，memlog 即凭）：`{ name: "webpush"|"bark"|"telegram"; send(target, payload) }`。
- **Bark 适配器**（`shared/ports/push/bark.ts`）：`BARK_URL`（含 key 的完整端点，如 `https://api.day.app/<key>` 或自托管）→ POST JSON `{title, body, url}`；未配置 → null。30s 超时 AbortController（与 webpush 同款纪律）。
- **Telegram 适配器**（`shared/ports/push/telegram.ts`）：`TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID` → POST `api.telegram.org/bot<token>/sendMessage` `{chat_id, text, disable_web_page_preview:true}`，text 为 `title\nbody\nurl` 三行；缺一 → null。
- **notify 发送面**：`deps.channels: PushPort[]`（worker 端 null-filtered 组装）。流程：判据链原样 → 全通道未配置 → skip 不写行（泛化「零订阅不烧首达」）→ webpush 通道按订阅循环（订阅为零该通道静默跳过）→ bark/telegram 各 send(target="") → **任一通道尝试即记 pushed 行**（发送即记账，通道级失败只记日志）。DND/免打扰/首达唯一判据一行不动。
- **worker 组装**：`[createWebPush(), createBarkPush(), createTelegramPush()].filter(Boolean)`。
- **State truth**：`BARK_URL`、`TELEGRAM_BOT_TOKEN`、`TELEGRAM_CHAT_ID`（④闭环 + AGENTS 登记 + .env.example 注释）。

## Testing Decisions

- 缝 A 既有 notify.test fixture 模式：deps.push → deps.channels 改造后既有断言全数迁移；新增 = bark/telegram fixture 通道收到 payload、通道失败不影响他通道与记账、全通道 null → skip 不写行、webpush 零订阅但 bark 可用 → 照常推。
- 适配器 = fixture server（真 HTTP）：Bark POST 形状（路径/JSON 体）、Telegram sendMessage 形状、env 缺项工厂 null。
- 判据链既有断言（dnd/already/skipped）零改动即过 = 零回归证明。

## Out of Scope

- 邮件（SMTP）渠道；按通道开关的偏好 UI（配置即启用，env 就是开关）；推送去重的通道级记账（UK 语义不动）。

## Further Notes

- owner 授权自主推进（第二批），通道选型与判据不变原则按推荐，memlog 可推翻。
- Bark 深链复用 PUBLIC_BASE_URL（点开跳战区），Telegram text 内嵌同链接。
