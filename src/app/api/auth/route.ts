import { NextResponse } from "next/server";
import { ADMIN_COOKIE, tokensMatch } from "@/shared/platform/adminGuard";

export const dynamic = "force-dynamic";

const COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 天

/**
 * 登录（epic-16）：POST {token} 验 ADMIN_TOKEN 落 httpOnly cookie。
 * middleware 对 /api/auth 豁免（守卫死锁避免）；本路由自校验。
 */
export async function POST(req: Request) {
  const adminToken = process.env.ADMIN_TOKEN ?? "";
  if (!adminToken) {
    return NextResponse.json({ error: "ADMIN_TOKEN 未配置，守卫未启用" }, { status: 400 });
  }
  const b = (await req.json().catch(() => null)) as { token?: string } | null;
  if (!b?.token || !(await tokensMatch(b.token, adminToken))) {
    return NextResponse.json({ error: "令牌不符" }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, adminToken, {
    httpOnly: true,
    sameSite: "strict",
    path: "/",
    maxAge: COOKIE_MAX_AGE,
  });
  return res;
}

/** 登出：清 cookie（配置态下凭 cookie 可达；未配置态调用无害）。 */
export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, "", {
    httpOnly: true,
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
  return res;
}
