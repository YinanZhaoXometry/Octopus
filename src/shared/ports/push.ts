/**
 * AD-3：推送只经此端口；Web Push 适配器属 epic-5，多渠道位预留（A2）。
 */
export interface PushPort {
  send(
    target: string,
    payload: { title: string; body: string; url: string },
  ): Promise<void>;
}
