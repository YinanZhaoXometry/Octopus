import type { LlmPort } from "../llm";

/**
 * AD-3/AD-16：LLM 适配器（openai-compatible chat completions，默认 deepseek-chat）。
 * 无 LLM_API_KEY → 工厂返回 null（参谋长入口给明确失败 + 手动起草兜底，grill 决议 2026-11-24）。
 * usage 由调用方记入 usage_log（AD-7）。
 */
export function createOpenAILlm(): (LlmPort & { model: string }) | null {
  const apiKey = process.env.LLM_API_KEY;
  if (!apiKey) return null;
  const baseUrl = process.env.LLM_BASE_URL ?? "https://api.deepseek.com";
  const model = process.env.LLM_MODEL ?? "deepseek-chat";
  return {
    model,
    async chat(input: { system: string; user: string }) {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 30_000);
      try {
        const res = await fetch(`${baseUrl}/chat/completions`, {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({
            model,
            messages: [
              { role: "system", content: input.system },
              { role: "user", content: input.user },
            ],
          }),
          signal: ctl.signal,
        });
        if (!res.ok) throw new Error(`LLM HTTP ${res.status}`);
        const json = (await res.json()) as {
          choices: Array<{ message: { content: string } }>;
          usage: { prompt_tokens: number; completion_tokens: number };
        };
        return {
          text: json.choices[0].message.content,
          usage: { inputTokens: json.usage.prompt_tokens, outputTokens: json.usage.completion_tokens },
        };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
