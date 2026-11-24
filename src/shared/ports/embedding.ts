/**
 * AD-3/AD-16：embedding 只经此端口；默认智谱 embedding-3，2048 维入 schema。
 * 聚合阶段（AD-14）为首个调用方，epic-2 接适配器。
 */
export interface EmbeddingPort {
  embed(text: string): Promise<{ vector: number[] }>;
}
