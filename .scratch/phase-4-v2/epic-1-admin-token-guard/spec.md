---
type: spec
phase: phase-4-v2
epic: epic-1-admin-token-guard
board: docs/initiative-intel-command-center/tickets/epic-admin-token-guard/epic-admin-token-guard.md
spec: spec.md
status: ready-for-agent
created: 2026-11-25
---

# Spec — epic-16(E10) ADMIN_TOKEN 写接口守卫

Status: ready-for-agent (2026-11-25)
需求源：spine Conventions L165（「单管理员 token 经 env `ADMIN_TOKEN` 保护写接口」声明契约）、C3 安全。owner 授权自主推进。

## Problem Statement

契约声明至今未落地：全部写接口裸奔。epic-13 PWA 后手机（同 LAN）可达 colima `*:3000`——共享 WiFi 下任何设备可写指挥台（建幕僚/删源/改偏好），当下真实暴露。

## Solution

Next middleware（`src/middleware.ts`，matcher `/api/:path*`）统一拦写方法；凭据= `x-admin-token` header 或 `admin_token` cookie。`ADMIN_TOKEN` 未配置=守卫关闭（单用户 localhost 信任模型，UX 零改——释疑：env 缺省关在此语境成立，因缺省部署不暴露；配置即守）。配套最小登录面：`POST /api/auth` 验 token 落 httpOnly cookie、`/login` 单表单页。

## User Stories

1. As 指挥官, I want 局域网内其他设备不能随意写我的指挥台, so that 决策档案只有我能改（C3/spine L165）。
2. As 指挥官, I want 不配置 ADMIN_TOKEN 时一切照旧, so that localhost 单用户体验零变化。

## Implementation Decisions

- **纯函数核心** `shared/platform/adminGuard.ts`：`guardDecision(method, adminToken, headerToken, cookieToken)` → `"pass" | "denied"`——非写方法（POST/PUT/PATCH/DELETE 之外，大小写不敏感）pass；token 未配置 pass；header/cookie 任一匹配 pass；否则 denied。**写方法集合含 PUT**（preferences 路由在用）。
- **时序安全比较**：两侧各 sha256 成固定 32B 再逐字节定长比较（Web Crypto subtle——Edge runtime 无 node:crypto，Node 22 侧同可用；比较时间与内容无关）。
- **middleware 薄壳**：`middlewareDecision(pathname, …)` 含 **`/api/auth` 豁免**（否则登录 POST 自身被拦=死锁），其余直通 guardDecision；denied → 401 `{error: 需要管理员凭据…}` 自说明。
- **`/api/auth`**：POST `{token}`——env 未配置 400；不符 401；匹配 200 + Set-Cookie `admin_token`（httpOnly/sameSite=strict/path=/，maxAge 30d）；DELETE=登出（清 cookie，配置态下凭 cookie 可达）。
- **`/login` 页**：单密码表单（shadcn Input/Button 同 settings 页范式）→ POST /api/auth → ok 跳 `/`；400 显示「未配置守卫」提示。
- cookie 存原 token：httpOnly+strict 已挡 JS/XSS 面；单管理员不做会话过期/轮换。

## Testing Decisions

- `tests/adminGuard.test.ts`：guardDecision 全矩阵（方法×配置态×凭据来源）；tokensMatch 等值/异值/不等长不抛；middlewareDecision 豁免 /api/auth；auth 路由直调 handler 断言状态码与 Set-Cookie 形状（vi.stubEnv 控制 env）。
- middleware.ts 本体 3 行薄壳不另测（决策逻辑全在纯函数）。

## Out of Scope

- 用户体系/多用户/会话过期；GET 拦截；页面级重定向（页面照常渲染，写操作 401 自说明）；SW 推送订阅流不受影响（同源 fetch 默认带 cookie）。

## Further Notes

- State truth：`ADMIN_TOKEN` 登记（owner file `src/middleware.ts`）；`.env.example` 同 commit 加行（④闭环绿）。
- 真暴露冒烟：配置 token 起栈后 curl 无凭据写=401、带 header=200、浏览器 /login 后写=正常。
