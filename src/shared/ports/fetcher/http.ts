import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import type { FetcherPort } from "../fetcher";

/**
 * AD-8：全系统唯一出站 HTTP 抓取面。私网/环回/链路本地在**连接前**拦截；
 * robots.txt 按主机缓存、Disallow 即跳过；仅 http/https。
 * 测试钩子（allowLoopbackForTest / robotsDisabled）只为本仓库测试存在，生产不传。
 */

const UA = "octopus/0.1 (single-user self-hosted)";
const ROBOTS_TTL_MS = 60 * 60 * 1000;

export interface FetcherOptions {
  allowLoopbackForTest?: boolean;
  robotsDisabled?: boolean;
}

export function isPrivateAddress(ip: string): boolean {
  if (ip === "::1") return true;
  if (ip.startsWith("::ffff:")) return isPrivateAddress(ip.slice(7)); // IPv4-mapped
  const v = isIP(ip);
  if (v === 4) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    );
  }
  if (v === 6) {
    const low = ip.toLowerCase();
    return (
      low.startsWith("fc") ||
      low.startsWith("fd") || // unique local fc00::/7
      low.startsWith("fe8") ||
      low.startsWith("fe9") ||
      low.startsWith("fea") ||
      low.startsWith("feb") || // link local fe80::/10
      low.startsWith("64:ff9b:") // NAT64 well-known prefix
    );
  }
  return true; // 解析不出的一律按私网对待（fail closed）
}

interface RobotsRule {
  disallow: string[];
}
const robotsCache = new Map<string, { rules: RobotsRule; fetchedAt: number }>();

function parseRobots(text: string, uaToken: string): RobotsRule {
  const lines = text.split("\n").map((l) => l.trim().toLowerCase());
  let inGroup = false;
  const disallow = new Set<string>();
  for (const line of lines) {
    if (line.startsWith("user-agent:")) {
      const agent = line.slice(11).trim();
      inGroup = agent === "*" || agent.includes(uaToken);
    } else if (inGroup && line.startsWith("disallow:")) {
      const path = line.slice(9).trim();
      if (path) disallow.add(path);
    }
  }
  return { disallow: [...disallow] };
}

function disallowed(rules: RobotsRule, pathname: string): boolean {
  return rules.disallow.some((p) => pathname.startsWith(p));
}

/**
 * TRUSTED_FETCH_HOSTS（epic-8 票 01）：自托管源（如 compose 内 RSSHub）落在私网/环回，
 * 精确 host:port 信任名单豁免**私网判定**——robots/UA/超时/scheme 白名单全部照旧（AD-8 其余纪律不动）。
 * 条目 `host`（无端口）只匹配该 host 的默认端口 80/443；名单外 fail-closed。
 */
function trustedHostKeys(): Set<string> {
  const raw = process.env.TRUSTED_FETCH_HOSTS ?? "";
  return new Set(
    raw
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

function isTrusted(hostname: string, port: string, protocol: string): boolean {
  const trusted = trustedHostKeys();
  const host = hostname.toLowerCase();
  if (trusted.has(`${host}:${port}`)) return true;
  const defaultPort = protocol === "https:" ? "443" : "80";
  return port === defaultPort && trusted.has(host);
}

export function createHttpFetcher(options: FetcherOptions = {}): FetcherPort {
  async function assertPublic(origin: string, hostname: string): Promise<void> {
    const u = new URL(origin);
    const effectivePort = u.port || (u.protocol === "https:" ? "443" : "80");
    if (isTrusted(hostname, effectivePort, u.protocol)) return; // 名单内：豁免私网判定（robots 照旧在外层）
    if (hostname === "localhost") throw new Error(`AD-8：私网/环回地址拒绝（${hostname}）`);
    const v = isIP(hostname);
    const addrs =
      v === 4 || v === 6 ? [{ address: hostname, family: v }] : await lookup(hostname, { all: true });
    for (const a of addrs) {
      const loopback = a.address === "::1" || a.address === "127.0.0.1";
      if (isPrivateAddress(a.address) && !(options.allowLoopbackForTest && loopback)) {
        throw new Error(`AD-8：私网/环回/链路本地地址拒绝（${a.address}）——SSRF 防御在连接前生效`);
      }
    }
  }

  async function rawFetch(url: string, init?: RequestInit): Promise<Response> {
    const u = new URL(url);
    if (u.protocol !== "http:" && u.protocol !== "https:") {
      throw new Error(`AD-8：scheme 白名单仅 http/https，收到 ${u.protocol}`);
    }
    await assertPublic(u.origin, u.hostname);
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 20_000);
    try {
      return await fetch(url, {
        ...init,
        headers: { "user-agent": UA, ...(init?.headers ?? {}) },
        signal: ctl.signal,
        redirect: "follow",
      });
    } finally {
      clearTimeout(timer);
    }
  }

  async function robotsFor(origin: string): Promise<RobotsRule> {
    const cached = robotsCache.get(origin);
    if (cached && Date.now() - cached.fetchedAt < ROBOTS_TTL_MS) return cached.rules;
    // 拉不到（404/网络/防御拒绝）按惯例视为允许——但**不缓存失败结果**，
    // 否则一次瞬时失败会让整个 TTL 周期的 Disallow 规则失效。
    try {
      const res = await rawFetch(`${origin}/robots.txt`);
      if (res.ok) {
        const rules = parseRobots(await res.text(), "octopus");
        robotsCache.set(origin, { rules, fetchedAt: Date.now() });
        return rules;
      }
    } catch {
      // 视为允许
    }
    return { disallow: [] };
  }

  return {
    async fetch(url: string) {
      const u = new URL(url);
      if (!options.robotsDisabled) {
        const rules = await robotsFor(u.origin);
        if (disallowed(rules, u.pathname)) {
          throw new Error(`robots.txt Disallow：${url} 被该主机规则禁止（AD-8 抓取纪律）`);
        }
      }
      const res = await rawFetch(url);
      return { status: res.status, body: await res.text() };
    },
  };
}
