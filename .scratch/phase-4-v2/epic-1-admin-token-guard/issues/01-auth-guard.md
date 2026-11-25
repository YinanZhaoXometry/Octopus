# 01: ADMIN_TOKEN 写接口守卫（middleware + 登录面）

**What to build:** 配置 `ADMIN_TOKEN` 后，/api 写方法（POST/PUT/PATCH/DELETE）需 `x-admin-token` header 或 `admin_token` cookie，否则 401；未配置零行为变化。`/api/auth` 验 token 落 httpOnly cookie；`/login` 单表单页。State truth + .env.example 同 commit。

**Blocked by:** None

**Status:** done 2026-11-25

- [x] `shared/platform/adminGuard.ts` 纯函数：guardDecision 全矩阵 + sha256+timingSafeEqual + middlewareDecision（/api/auth 豁免）
- [x] `src/middleware.ts`（matcher /api/:path*）+ `src/app/api/auth/route.ts`（POST 登录/DELETE 登出）
- [x] `src/app/login/page.tsx` 单表单页（settings 页同范式）
- [x] `tests/adminGuard.test.ts` 全矩阵 + auth handler 直调断言
- [x] `.env.example` ADMIN_TOKEN 行 + AGENTS.md State truth；`just spec` 全绿
