import { describe, it, expect, afterEach } from "vitest";
import { createServer, type Server } from "node:http";

// 缝 A：真 HTTP fixture server（fetcher.test.ts 同款先例）。适配器内部走真实 fetch 循环。
function fixtureServer(handler: (res: import("node:http").ServerResponse, body: string) => void) {
  const bodies: string[] = [];
  const server: Server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      bodies.push(raw);
      handler(res, raw);
    });
  });
  const listen = () =>
    new Promise<number>((ok) => server.listen(0, "127.0.0.1", () => ok((server.address() as { port: number }).port)));
  return { server, bodies, listen };
}

const okBody = (n: number, tokens: number) =>
  JSON.stringify({
    data: Array.from({ length: n }, (_, i) => ({ embedding: [i / 10, 0.5, 1] })),
    usage: { prompt_tokens: tokens, total_tokens: tokens },
  });

function withEnv(baseUrl: string): void {
  process.env.EMBEDDING_API_KEY = "test-key";
  process.env.EMBEDDING_BASE_URL = baseUrl;
}

function clearEnv(): void {
  delete process.env.EMBEDDING_API_KEY;
  delete process.env.EMBEDDING_BASE_URL;
}

describe("embedding 适配器 embedMany 批量（epic-7 票 01）", () => {
  afterEach(clearEnv);

  it("单请求携带 N 条 input，返回 N 条向量与合计 usage", async () => {
    const f = fixtureServer((res, body) => {
      const parsed = JSON.parse(body) as { input: string[] };
      res.writeHead(200, { "content-type": "application/json" });
      res.end(okBody(parsed.input.length, 21));
    });
    withEnv(`http://127.0.0.1:${await f.listen()}`);
    const { createOpenAIEmbedding } = await import("../src/shared/ports/embedding/openai");
    const emb = createOpenAIEmbedding()!;
    const r = await emb.embedMany(["一", "二", "三"]);
    expect(r.vectors).toHaveLength(3);
    expect(r.vectors[0]).toEqual([0, 0.5, 1]);
    expect(r.usage.inputTokens).toBe(21);
    expect(f.bodies).toHaveLength(1); // 一次请求，不是三次
    expect((JSON.parse(f.bodies[0]) as { input: string[] }).input).toEqual(["一", "二", "三"]);
    f.server.close();
  });

  it("批量 429 → 退避重试后 200；耗尽 → 抛错（聚合接批级降级）", async () => {
    let served = 0;
    const f = fixtureServer((res, body) => {
      served += 1;
      if (served <= 2) {
        res.writeHead(429, { "retry-after": "0" });
        res.end();
      } else {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(okBody((JSON.parse(body) as { input: string[] }).input.length, 5));
      }
    });
    withEnv(`http://127.0.0.1:${await f.listen()}`);
    const { createOpenAIEmbedding } = await import("../src/shared/ports/embedding/openai");
    const emb = createOpenAIEmbedding({ retryBaseMs: 1 })!;
    const r = await emb.embedMany(["a", "b"]);
    expect(r.vectors).toHaveLength(2);
    expect(served).toBe(3);

    const f2 = fixtureServer((res) => {
      res.writeHead(429, { "retry-after": "0" });
      res.end();
    });
    withEnv(`http://127.0.0.1:${await f2.listen()}`);
    const emb2 = createOpenAIEmbedding({ retryBaseMs: 1, maxAttempts: 2 })!;
    await expect(emb2.embedMany(["x"])).rejects.toThrow("embedding HTTP 429");
    f.server.close();
    f2.server.close();
  });
});
