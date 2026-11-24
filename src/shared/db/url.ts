import { createHash } from "node:crypto";

/**
 * AD-6：URL 规范化全仓库唯一实现点（断言③守位置——出现在 shared/db 之外即红）。
 * 规则：小写 host、去 fragment、去尾斜杠、剥跟踪参数、参数排序（同 URL 不同书写 → 同哈希）。
 */
const TRACKING_PARAMS = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "utm_id",
  "fbclid",
  "gclid",
  "msclkid",
  "dclid",
  "mc_cid",
  "mc_eid",
  "igshid",
  "ref",
  "ref_src",
]);

export function normalizeUrl(raw: string): string {
  const u = new URL(raw);
  u.hostname = u.hostname.toLowerCase();
  u.hash = "";
  const keep = [...u.searchParams.entries()]
    .filter(([k]) => !TRACKING_PARAMS.has(k.toLowerCase()))
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const pathname = u.pathname;
  u.search = "";
  for (const [k, v] of keep) u.searchParams.append(k, v);
  let s = u.toString();
  if (s.endsWith("/") && pathname !== "/") s = s.slice(0, -1);
  return s;
}

export function urlHash(raw: string): string {
  return createHash("sha256").update(normalizeUrl(raw)).digest("hex");
}
