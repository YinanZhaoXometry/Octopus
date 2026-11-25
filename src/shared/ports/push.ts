/**
 * AD-3：推送只经此端口；Web Push 适配器属 epic-5，多渠道位由 epic-10 落地
 * （Bark/Telegram 同形状适配器；name 供通知面区分 webpush 的按订阅循环语义）。
 */
export interface PushPort {
  name: "webpush" | "bark" | "telegram" | "email";
  send(
    target: string,
    payload: { title: string; body: string; url: string },
  ): Promise<void>;
}
