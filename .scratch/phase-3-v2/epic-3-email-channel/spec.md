---
type: spec
phase: phase-3-v2
epic: epic-3-email-channel
board: docs/initiative-intel-command-center/tickets/epic-email-channel/epic-email-channel.md
spec: spec.md
status: ready-for-agent
created: 2026-11-25
---

# Spec — epic-15(E9) 邮件推送渠道

Status: ready-for-agent (2026-11-25)
需求源：PRD §6.2（邮件推送渠道）、AD-3 端口。owner 授权自主推进。

## Problem Statement

到达面缺邮箱入口——Bark/TG 之外，邮件是最通用的归档型通知（可搜、可转发、永不丢）。

## Solution

nodemailer SMTP 适配器（`name: "email"`）接入 notify 通道数组；六 env：`SMTP_HOST`/`SMTP_PORT`（默认 465 secure）/`SMTP_USER`/`SMTP_PASS`/`SMTP_FROM`/`SMTP_TO`——HOST、FROM、TO 任一缺 → 工厂 null（通道关闭）。邮件 html+text 双体（标题=幕僚·高优情报、正文批注、深链按钮）。

## User Stories

1. As 指挥官, I want 高优情报进我的邮箱（html 深链按钮）, so that 归档型通知永不丢（R8/FR-25）。
2. As 指挥官, I want 不配 SMTP 时零行为变化, so that 通道数组语义不动（epic-10 零通道不烧首达）。

## Implementation Decisions

- 适配器 `shared/ports/push/email.ts`：`createEmailPush(transport?)`——生产 nodemailer.createTransport({host,port,secure,port===465,auth})；测试注入 `jsonTransport`（零真网络）。send(target="", payload) → mail({from: SMTP_FROM, to: SMTP_TO, subject: payload.title, text, html: `<p>body</p><a href=url>打开情报</a>`}）。
- worker 通道数组追加 `createEmailPush()`。
- State truth：六 env 登记（④闭环 + .env.example 注释 + AGENTS）。

## Testing Decisions

- fixture jsonTransport：断言 mail 形状（from/to/subject/text 含深链/html 含 <a>）；env 缺项工厂 null；notify 既有断言零回归（email 按直发通道参与）。

## Out of Scope

- 多收件人；模板；附件。

## Further Notes

- owner 授权自主推进（第三批）；真发信 owner 配 env 冒烟。
