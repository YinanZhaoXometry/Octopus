import { describe, it, expect, afterAll, beforeAll } from "vitest";
import { createServer, type Server } from "node:http";

// 缝 A 变体：DB 无关——本地 http fixture server 当外部世界，DB 全程不出现。
// robots / SSRF / scheme 白名单都在端口内（AD-8），业务代码不得自建抓取通道。
let server: Server;
let port: number;
let robotsHits = 0;
let okHits = 0;
let privateHits = 0;

beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.url === "/robots.txt") {
      robotsHits++;
      res.end("User-agent: *\nDisallow: /private\n");
    } else if (req.url === "/ok") {
      okHits++;
      res.end("hello octopus");
    } else if (req.url?.startsWith("/private")) {
      privateHits++;
      res.end("secret");
    } else {
      res.statusCode = 404;
      res.end();
    }
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  port = (server.address() as { port: number }).port;
});

afterAll(() => new Promise<void>((r) => server.close(() => r())));

describe("fetcher 端口适配器（AD-8 安全抓取面）", async () => {
  const { createHttpFetcher } = await import("../src/shared/ports/fetcher/http");

  it("正常路径：200 + body", async () => {
    const f = createHttpFetcher({ allowLoopbackForTest: true });
    const r = await f.fetch(`http://127.0.0.1:${port}/ok`);
    expect(r.status).toBe(200);
    expect(r.body).toContain("hello octopus");
  });

  it("SSRF：环回地址在连接前拒绝——独立计数器证明零请求到达", async () => {
    let hits = 0;
    const solo = createServer((_req, res) => {
      hits++;
      res.end("should never happen");
    });
    await new Promise<void>((r) => solo.listen(0, "127.0.0.1", r));
    const soloPort = (solo.address() as { port: number }).port;
    try {
      const f = createHttpFetcher({ robotsDisabled: true });
      await expect(f.fetch(`http://127.0.0.1:${soloPort}/ok`)).rejects.toThrow(/私网|环回/);
      expect(hits).toBe(0);
    } finally {
      await new Promise<void>((r) => solo.close(() => r()));
    }
  });

  it("scheme 白名单：非 http(s) 拒绝", async () => {
    const f = createHttpFetcher();
    await expect(f.fetch("ftp://example.com/x")).rejects.toThrow(/scheme/);
  });

  it("robots：Disallow 路径跳过；robots 按主机只拉一次", async () => {
    const f = createHttpFetcher({ allowLoopbackForTest: true });
    await expect(f.fetch(`http://127.0.0.1:${port}/private/secret`)).rejects.toThrow(/robots/);
    await f.fetch(`http://127.0.0.1:${port}/ok`);
    await f.fetch(`http://127.0.0.1:${port}/ok`);
    expect(robotsHits).toBe(1);
    expect(privateHits).toBe(0);
  });
});
