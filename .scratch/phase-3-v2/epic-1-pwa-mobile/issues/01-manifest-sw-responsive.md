# 01: manifest + sw + 四页响应式

**What to build:** 手机浏览器可安装（standalone 主屏图标）、375~768px 四页全可用不溢出、桌面零回归。

**Blocked by:** None

**Status:** done 2026-11-25

- [x] `app/manifest.ts`：standalone/icons 192+512（程序生成 PNG）/theme 色
- [x] `public/sw.js` 最小 SW（静态缓存优先/页面与 /api 网络优先/跨域跳过/版本戳）+ layout 注册
- [x] deck：≤768px 单列卡片、战区 Tab 横滚、摘要行折行
- [x] roles 抽屉全宽；favorites 表格 overflow-x-auto；settings 单列
- [x] `just spec` 全绿（既有断言零回归）+ `next build` 干净
