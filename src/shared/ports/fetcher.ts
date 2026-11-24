/**
 * AD-3/AD-8：源抓取只经此端口；SSRF 私网拦截与 robots.txt 尊重统一在本端口的
 * 适配器层实现（epic-2），业务代码不得自建抓取通道。
 */
export interface FetcherPort {
  fetch(url: string): Promise<{ status: number; body: string }>;
}
