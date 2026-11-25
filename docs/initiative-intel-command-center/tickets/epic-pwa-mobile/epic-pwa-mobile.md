---
type: epic
title: "Phase3/E7：PWA + 移动端适配"
parent: initiative-intel-command-center
covers: ["R1", "R2"]
after: ["epic-inspiration-structure"]
refined: true
risk: medium
---

# Phase3/E7：PWA + 移动端适配

## Description

PRD §6.2「移动端适配打磨/PWA 后续评估」闭合：manifest（standalone/图标 192+512/theme 色）+ 最小 service worker（静态资源缓存优先、页面网络优先、跨域跳过）+ layout 注册；deck/roles/favorites/settings 四页移动端断点响应式（≤768px 单列、表格降级、触控目标）。

## Outcome

手机浏览器可达可安装：加到主屏后全屏 standalone 打开指挥台，小屏不再横向溢出。

## Done when

- [ ] manifest（standalone/192+512 图标/theme 色/shortcuts）+ 最小 sw.js + layout 注册。
- [ ] 四页 ≤768px 响应式：deck 单列/角标不溢出、表格页横向滚动、触控目标 ≥44px。
- [ ] `just spec` 全绿 + `next build` 干净 + 桌面体验零回归（既有断言全过）。

## Boundaries

- 不做离线数据缓存（SQLite 数据本地主权不走 SW 缓存面）；不做推送 SDK 变更（Web Push 通道原样）。
- Must not change：桌面 1280px+ 的现有体验与键盘纪律（UX spine）。

## Notes

- owner 授权自主推进（第三批）。
- refine 走 nz 工程链（2026-11-25，自主模式）：Next metadata manifest route + 手写最小 sw（不引 PWA 框架依赖）；图标=程序生成 PNG（192/512 双尺寸，八爪鱼主题色）；真机安装/离线验证留 owner 人工冒烟。
- spec — `../../../../.scratch/phase-3-v2/epic-1-pwa-mobile/spec.md`
