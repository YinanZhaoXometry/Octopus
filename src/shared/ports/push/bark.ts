import type { PushPort } from "../push";

/**
 * AD-3：Bark 推送适配器（epic-10）。BARK_URL = 含 key 的完整端点
 * （如 https://api.day.app/<key> 或自托管地址）→ POST JSON {title, body, url}。
 * 未配置 → 工厂返回 null（通知面「零通道不烧首达」）。
 */
export function createBarkPush(): (PushPort & { name: "bark" }) | null {
  const url = process.env.BARK_URL;
  if (!url) return null;
  return {
    name: "bark",
    async send(_target, payload) {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 30_000);
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ title: payload.title, body: payload.body, url: payload.url }),
          signal: ctl.signal,
        });
        if (!res.ok) throw new Error(`bark HTTP ${res.status}`);
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
