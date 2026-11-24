/**
 * AD-3：LLM 调用只能经此端口，供应商细节进适配器（默认 deepseek-chat，AD-16）。
 * 一切调用必须穿过唯一计量包装（AD-7）——计量与回执实现属 epic-3，此处只立接口面。
 */
export interface LlmPort {
  chat(input: { system: string; user: string }): Promise<{
    text: string;
    usage: { inputTokens: number; outputTokens: number };
  }>;
}
