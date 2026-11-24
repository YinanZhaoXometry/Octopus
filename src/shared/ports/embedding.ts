/**
 * AD-3/AD-16：embedding 只经此端口；默认智谱 embedding-3，2048 维入 schema。
 * usage 随返回值上交，调用方记入 usage_log（AD-7，append-only）。
 * 聚合阶段（AD-14）为首个调用方。
 */
export interface EmbeddingPort {
  embed(text: string): Promise<{
    vector: number[];
    usage: { inputTokens: number; outputTokens: number };
  }>;
}
