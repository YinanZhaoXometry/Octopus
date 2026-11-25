---
type: epic
title: "Phase2/E4：多推送渠道（Bark+Telegram）"
parent: initiative-intel-command-center
covers: ["R8"]
after: ["epic-eval-calibration"]
refined: true
risk: low
---

# Phase2/E4：多推送渠道（Bark+Telegram）

## Description

Bark 与 Telegram Bot 适配器接 AD-3 端口多渠道位（PRD §6.2 v2 项部分闭合；邮件渠道延后）。AD-13 判据链零改动：「零订阅不烧首达」泛化为「零通道不烧首达」（全部通道未配置 → skip 不写行）；发送面 = 通道数组——webpush 按 push_subscriptions 循环、Bark/Telegram 各发送一次；通道失败互不拖累；「发送即记账」语义原样（AD-13 注释语义已覆盖全通道失败态）。

## Outcome

手机（Bark）与 Telegram 任一配置即达；指挥官不在台前的到达面从浏览器扩展到手机原生通知。

## Done when

- [x] Bark/Telegram 适配器：fixture server 断言请求形状；env 缺项工厂 null。
- [x] notify 通道数组化：判据链既有断言零改动全过；全通道 null → skip 不写行；通道失败互不拖累、pushed 照记。
- [x] worker 三通道组装 + State truth 三 env 登记（④闭环绿）+ `just spec` 全绿。

## Boundaries

- 判据链（origin/无 sent 行/幕僚活跃/免打扰）一行不动（AD-13）。
- Must not change：notifications 表判据语义；preferences 免打扰。
- 邮件渠道延后（memlog 开题行有理由）。

## Notes

- owner 授权自主推进（第二批）。
- refine 走 nz 工程链（2026-11-25，自主模式）：PushPort 加 name；notify deps.push → deps.channels；「零订阅不烧首达」泛化「零通道不烧首达」；邮件延后。
- spec — `../../../../.scratch/phase-2-v2/epic-4-multichannel-push/spec.md`
