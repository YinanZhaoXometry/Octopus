import type { EmbeddingPort } from "../embedding";

/**
 * AD-3/AD-16：embedding 适配器（openai-compatible /embeddings，默认智谱 embedding-3）。
 * 无 EMBEDDING_API_KEY → 工厂返回 null（聚合降级全 1:1，grill 决议 2026-11-24）。
 * 计量（AD-7）：usage 由调用方记入 usage_log（append-only，仅 INSERT）。
 * 429 限流退避重试（2026-11-24 现场）：尊重 Retry-After（秒，上限 60s），缺省指数退避；
 * 耗尽仍 429 则抛错——聚合层接单条降级 1:1。retryBaseMs/maxAttempts 仅测试注入，生产走默认。
 */

export interface OpenAIEmbeddingOptions {
  retryBaseMs?: number; // 默认 2000
  maxAttempts?: number; // 默认 4（首发 + 至多 3 次重试）
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function createOpenAIEmbedding(
  opts: OpenAIEmbeddingOptions = {},
): (EmbeddingPort & { model: string }) | null {
  const apiKey = process.env.EMBEDDING_API_KEY;
  if (!apiKey) return null;
  const baseUrl = process.env.EMBEDDING_BASE_URL ?? "https://open.bigmodel.cn/api/paas/v4";
  const model = process.env.EMBEDDING_MODEL ?? "embedding-3";
  const retryBaseMs = opts.retryBaseMs ?? 2_000;
  const maxAttempts = opts.maxAttempts ?? 4;
  return {
    model,
    async embedMany(texts: string[]) {
      let lastError: Error = new Error("embedding：未尝试");
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), 30_000);
        try {
          const res = await fetch(`${baseUrl}/embeddings`, {
            method: "POST",
            headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
            body: JSON.stringify({ model, input: texts }),
            signal: ctl.signal,
          });
          if (res.status === 429 && attempt < maxAttempts) {
            const retryAfter = Number(res.headers.get("retry-after"));
            const waitMs = Number.isFinite(retryAfter) && retryAfter > 0
              ? Math.min(retryAfter * 1000, 60_000)
              : Math.min(retryBaseMs * 2 ** (attempt - 1), 30_000);
            lastError = new Error(`embedding HTTP 429`);
            await sleep(waitMs);
            continue;
          }
          if (!res.ok) throw new Error(`embedding HTTP ${res.status}`);
          const json = (await res.json()) as {
            data: Array<{ embedding: number[] }>;
            usage: { prompt_tokens: number; total_tokens: number };
          };
          return {
            vectors: json.data.map((d) => d.embedding),
            usage: { inputTokens: json.usage.prompt_tokens, outputTokens: 0 },
          };
        } finally {
          clearTimeout(timer);
        }
      }
      throw lastError;
    },
  };
}
