---
type: spec
phase: phase-3-v2
epic: epic-1-pwa-mobile
board: docs/initiative-intel-command-center/tickets/epic-pwa-mobile/epic-pwa-mobile.md
spec: spec.md
status: ready-for-agent
created: 2026-11-25
---

# Spec — epic-13(E7) PWA + 移动端适配

Status: ready-for-agent (2026-11-25)
需求源：PRD §6.2（移动端适配打磨/PWA 后续评估）。owner 授权自主推进。

## Problem Statement

v1 形态锁死桌面 1280px——手机浏览器打开指挥台横向溢出、触控目标过小；也无 PWA 安装面（主屏/standalone）。

## Solution

Next metadata manifest + 手写最小 service worker（静态缓存优先/页面网络优先/跨域与 API 跳过）+ layout 注册；四页 ≤768px 断点响应式。

## User Stories

1. As 指挥官, I want 手机浏览器把指挥台加到主屏全屏打开（standalone）, so that 通勤/碎片时间巡查（PRD §6.2）。
2. As 指挥官, I want 375~768px 小屏下不横向溢出、卡片单列、表格可滑, so that 手机上四页全可用。
3. As 指挥官, I want 桌面体验零变化, so that 主战场（键盘流）不被打扰。

## Implementation Decisions

- **manifest**：`app/manifest.ts`（Next metadata route）：name/short_name 八爪鱼主题、display standalone、theme/background 色（暗色 #0a0a0a 系）、icons 192+512（程序生成 PNG，八爪鱼主题色圆角方块 + 触手轮廓路径）。
- **sw.js**：`public/sw.js` 手写（零依赖）： precache `/` 骨架与静态资源（/_next/static 缓存优先）、页面与 /api 网络优先（失败回缓存）、跨域与推送相关跳过；`layout.tsx` 注册 + `viewport`/`themeColor` export。版本号常量戳缓存名。
- **响应式**：Tailwind 断点 `md:`/`lg:`——deck 顶栏战区 Tab 横向滚动、卡片单列、摘要行折行；roles 白盒抽屉全宽；favorites 表格容器 `overflow-x-auto`；settings 表单单列。触控目标 ≥44px（按钮 size 默认已是，检查 md 以下不缩小）。
- **零新依赖**（不引 next-pwa 等框架——最小面手写）；零 env 变更。

## Testing Decisions

- `just spec` 既有断言零回归（客户端组件多为 UI，TDD 面窄——诚实声明：本 epic 以 build 干净 + 既有 119 断言回归 + 人工真机冒烟为门）；sw 缓存策略纯函数（strategies 判定）抽出来可测则测。
- 人工冒烟留 owner：手机浏览器安装 + 离线打开骨架。

## Out of Scope

- 离线数据缓存/后台同步；推送 SDK 变更；平板专属布局。

## Further Notes

- owner 授权自主推进（第三批）；图标与 sw 版本号升级纪律写 ticket 注释（改静态资源必 bump 版本戳）。
