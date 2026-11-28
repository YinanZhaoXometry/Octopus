/**
 * 内部供应商传输接缝（AD-3 内部接缝）：仅允许宿主装配根（worker、HTTP 路由、脚本、测试）与
 * `shared/ports` 内部引用；业务模块（`src/modules/**`）严禁直接引用，一律经 `Metered*Port` 消费。
 */

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface LlmTransport {
  readonly model: string;
  chat(input: { system: string; user: string }): Promise<{
    text: string;
    usage: TokenUsage;
  }>;
}

export interface EmbeddingTransport {
  readonly model: string;
  embedMany(texts: string[]): Promise<{
    vectors: number[][];
    usage: TokenUsage;
  }>;
}
