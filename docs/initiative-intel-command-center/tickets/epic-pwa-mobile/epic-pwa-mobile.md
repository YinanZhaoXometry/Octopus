---
type: epic
title: "Phase3/E7：PWA + 移动端适配"
parent: initiative-intel-command-center
covers: ["R1", "R2"]
after: ["epic-inspiration-structure"]
refined: false
risk: medium
---

# Phase3/E7：PWA + 移动端适配

## Description

PRD §6.2「移动端适配打磨/PWA 后续评估」闭合：manifest（standalone/图标 192+512/theme 色）+ 最小 service worker（静态资源缓存优先、页面网络优先、跨域跳过）+ layout 注册；deck/roles/favorites/settings 四页移动端断点响应式（≤768px 单列、表格降级、触控目标）。

## Outcome

手机浏览器可达可安装：加到主屏后全屏 standalone 打开指挥台，小屏不再横向溢出。

## Done when

- [ ] （refine 时落档）

## Boundaries

- 不做离线数据缓存（SQLite 数据本地主权不走 SW 缓存面）；不做推送 SDK 变更（Web Push 通道原样）。
- Must not change：桌面 1280px+ 的现有体验与键盘纪律（UX spine）。

## Notes

- owner 授权自主推进（第三批）。requirements 于 refine 时落档。
