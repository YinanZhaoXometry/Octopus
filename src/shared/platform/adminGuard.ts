import { createHash, timingSafeEqual } from "node:crypto";

/**
 * ADMIN_TOKEN 写接口守卫（spine Conventions：单管理员 token 保护写接口）。
 * 语义：ADMIN_TOKEN 未配置=守卫关闭（单用户 localhost 信任模型，UX 零变化）；
 * 配置后写方法（POST/PUT/PATCH/DELETE）需 x-admin-token header 或 admin_token cookie。
 * GET/HEAD 永不拦。
 */

export const ADMIN_COOKIE = "admin_token";

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export type GuardDecision = "pass" | "denied";

/** 时序安全比较：两侧各 sha256 成固定 32B 再比较（长度不等的裸 timingSafeEqual 会抛）。 */
export function tokensMatch(provided: string, adminToken: string): boolean {
  const a = createHash("sha256").update(provided).digest();
  const b = createHash("sha256").update(adminToken).digest();
  return timingSafeEqual(a, b);
}

/** 守卫判定纯函数。method 大小写不敏感。 */
export function guardDecision(
  method: string,
  adminToken: string,
  headerToken: string | null,
  cookieToken: string | undefined,
): GuardDecision {
  if (!WRITE_METHODS.has(method.toUpperCase())) return "pass";
  if (!adminToken) return "pass";
  // 空串凭据视为缺席（header/cookie 任一真值生效）
  const provided = headerToken || cookieToken;
  if (provided && tokensMatch(provided, adminToken)) return "pass";
  return "denied";
}

/**
 * middleware 决策：`/api/auth` 豁免（否则登录 POST 自身被拦=死锁；路由自校验），
 * 其余路径直通 guardDecision。
 */
export function middlewareDecision(
  pathname: string,
  method: string,
  adminToken: string,
  headerToken: string | null,
  cookieToken: string | undefined,
): GuardDecision {
  if (pathname === "/api/auth") return "pass";
  return guardDecision(method, adminToken, headerToken, cookieToken);
}
