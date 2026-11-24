import { describe, it, expect, afterEach } from "vitest";
import { createServer, type Server } from "node:http";

// 缝 A：真 HTTP fixture server（fetcher.test.ts 同款先例）。适配器内部走真实 fetch 循环。
function fixtureServer(responses: Array<{ status: number; headers?: Record<string, string>; body?: string }>) {
  let served = 0;
  const server: Server = createServer((req, res) => {
    const r = responses[Math.min(served, responses.length - 1)];
    served += 1;
    res.writeHead(r.status, r.headers);
    res.end(r.body ?? "");
  });
  const listen = () =>
    new Promise<number>((ok) => server.listen(0, "127.0.0.1", () => ok((server.address() as { port: number }).port)));
  return { server, hits: () => served, listen };
}

function withEnv(baseUrl: string): void {
  process.env.EMBEDDING_API_KEY = "test-key";
  process.env.EMBEDDING_BASE_URL = baseUrl;
}

function clearEnv(): void {
  delete process.env.EMBEDDING_API_KEY;
  delete process.env.EMBEDDING_BASE_URL;
}

describe("embedding 适配器 429 退避重试（智谱限流 2026-11-24 现场）", () => {
  afterEach(clearEnv);

  it("429 → 退避重试 → 最终 200 返回向量与 usage", async () => {
    const ok = JSON.stringify({
      data: [{ embedding: [0.1, 0.2, 0.3] }],
      usage: { prompt_tokens: 7, total_tokens: 7 },
    });
    const f = fixtureServer([
      { status: 429, headers: { "retry-after": "0" } },
      { status: 429 }, // 无 Retry-After → 指数退避（测试基数 1ms）
      { status: 200, body: ok },
    ]);
    withEnv(`http://127.0.0.1:${await f.listen()}`);
    const { createOpenAIEmbedding } = await import("../src/shared/ports/embedding/openai");
    const emb = createOpenAIEmbedding({ retryBaseMs: 1 })!;
    const r = await emb.embed("hello");
    expect(r.vector).toEqual([0.1, 0.2, 0.3]);
    expect(r.usage.inputTokens).toBe(7);
    expect(f.hits()).toBe(3); // 共 3 次请求：429/429/200
    f.server.close();
  });

  it("重试耗尽仍 429 → 抛错（聚合层接单条降级）", async () => {
    const f = fixtureServer([{ status: 429, headers: { "retry-after": "0" } }]);
    withEnv(`http://127.0.0.1:${await f.listen()}`);
    const { createOpenAIEmbedding } = await import("../src/shared/ports/embedding/openai");
    const emb = createOpenAIEmbedding({ retryBaseMs: 1, maxAttempts: 2 })!;
    await expect(emb.embed("hello")).rejects.toThrow("embedding HTTP 429");
    expect(f.hits()).toBe(2); // 首发一次 + 重试一次
    f.server.close();
  });
});
