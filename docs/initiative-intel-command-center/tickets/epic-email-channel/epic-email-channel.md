---
type: epic
title: "Phase3/E9：邮件推送渠道"
parent: initiative-intel-command-center
covers: ["R8"]
after: ["epic-quick-action-execution"]
refined: false
risk: low
---

# Phase3/E9：邮件推送渠道

## Description

PRD §6.2 邮件渠道闭合：nodemailer SMTP 适配器（PushPort name="email"）接入既有通道数组；SMTP_HOST/PORT/USER/PASS/FROM/TO 六 env 缺一（TO/FROM 必需、HOST 必需，其余有默认）即关闭；html+text 双体深链邮件。测试走 jsonTransport 注入（不依赖真 SMTP）。

## Outcome

高优情报可进邮箱——到达面补齐最后一个 PRD 列名渠道。

## Done when

- [ ] （refine 时落档）

## Boundaries

- 通道数组语义零改动（判据/记账/失败隔离原样）。
- 不做：多收件人、模板系统、订阅管理。

## Notes

- owner 授权自主推进（第三批）。requirements 于 refine 时落档。
