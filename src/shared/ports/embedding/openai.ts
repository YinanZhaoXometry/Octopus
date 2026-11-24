import type { EmbeddingPort } from "../embedding";

/**
 * AD-3/AD-16：embedding 适配器（openai-compatible /embeddings，默认智谱 embedding-3）。
 * 无 EMBEDDING_API_KEY → 工厂返回 null（聚合降级全 1:1，grill 决议 2026-11-24）。
 * 计量（AD-7）：usage 由调用方记入 usage_log（append-only，仅 INSERT）。
 */
export function createOpenAIEmbedding(): (EmbeddingPort & { model: string }) | null {
  const apiKey = process.env.EMBEDDING_API_KEY;
  if (!apiKey) return null;
  const baseUrl = process.env.EMBEDDING_BASE_URL ?? "https://open.bigmodel.cn/api/paas/v4";
  const model = process.env.EMBEDDING_MODEL ?? "embedding-3";
  return {
    model,
    async embed(text: string) {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 30_000);
      try {
        const res = await fetch(`${baseUrl}/embeddings`, {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({ model, input: [text] }),
          signal: ctl.signal,
        });
        if (!res.ok) throw new Error(`embedding HTTP ${res.status}`);
        const json = (await res.json()) as {
          data: Array<{ embedding: number[] }>;
          usage: { prompt_tokens: number; total_tokens: number };
        };
        return {
          vector: json.data[0].embedding,
          usage: { inputTokens: json.usage.prompt_tokens, outputTokens: 0 },
        };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
