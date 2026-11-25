import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE, middlewareDecision } from "@/shared/platform/adminGuard";

/**
 * ADMIN_TOKEN 写接口守卫（epic-16）：决策全在 adminGuard 纯函数（可测），
 * 本体只做接线。denied → 401 自说明（浏览器先 /login 落 cookie）。
 * Edge runtime（无 node:crypto）——adminGuard 走 Web Crypto。
 */
export async function middleware(req: NextRequest) {
  const decision = await middlewareDecision(
    req.nextUrl.pathname,
    req.method,
    process.env.ADMIN_TOKEN ?? "",
    req.headers.get("x-admin-token"),
    req.cookies.get(ADMIN_COOKIE)?.value,
  );
  if (decision === "denied") {
    return NextResponse.json(
      { error: "需要管理员凭据（/login 登录或 x-admin-token header）" },
      { status: 401 },
    );
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*"],
};
