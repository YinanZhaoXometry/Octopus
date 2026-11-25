/**
 * ADMIN_TOKEN 写接口守卫（spine Conventions：单管理员 token 保护写接口）。
 * 语义：ADMIN_TOKEN 未配置=守卫关闭（单用户 localhost 信任模型，UX 零变化）；
 * 配置后写方法（POST/PUT/PATCH/DELETE）需 x-admin-token header 或 admin_token cookie。
 * GET/HEAD 永不拦。
 *
 * crypto 用 Web Crypto（crypto.subtle）——middleware 跑在 Edge runtime，无 node:crypto；
 * Node 22 侧同样可用（globalThis.crypto）。
 */

export const ADMIN_COOKIE = "admin_token";

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export type GuardDecision = "pass" | "denied";

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  // 两侧均为 sha256 摘要，定长 32B；逐字节异或累计（比较时间与内容无关）
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

/** 时序安全比较：两侧各 sha256 成固定 32B 再逐字节定长比较。 */
export async function tokensMatch(provided: string, adminToken: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(provided)),
    crypto.subtle.digest("SHA-256", enc.encode(adminToken)),
  ]);
  return timingSafeEqualBytes(new Uint8Array(a), new Uint8Array(b));
}

/** 守卫判定纯函数。method 大小写不敏感。 */
export async function guardDecision(
  method: string,
  adminToken: string,
  headerToken: string | null,
  cookieToken: string | undefined,
): Promise<GuardDecision> {
  if (!WRITE_METHODS.has(method.toUpperCase())) return "pass";
  if (!adminToken) return "pass";
  // 空串凭据视为缺席（header/cookie 任一真值生效）
  const provided = headerToken || cookieToken;
  if (provided && (await tokensMatch(provided, adminToken))) return "pass";
  return "denied";
}

/**
 * middleware 决策：`/api/auth` 豁免（否则登录 POST 自身被拦=死锁；路由自校验），
 * 其余路径直通 guardDecision。
 */
export async function middlewareDecision(
  pathname: string,
  method: string,
  adminToken: string,
  headerToken: string | null,
  cookieToken: string | undefined,
): Promise<GuardDecision> {
  if (pathname === "/api/auth") return "pass";
  return guardDecision(method, adminToken, headerToken, cookieToken);
}
