import type { PushPort } from "../push";

/**
 * AD-3：Telegram Bot 推送适配器（epic-10）。TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID
 * → POST sendMessage（text 三行：标题/批注/深链，关预览）。缺一 → 工厂 null。
 */
export function createTelegramPush(): (PushPort & { name: "telegram" }) | null {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return null;
  const apiBase = process.env.TELEGRAM_API_BASE ?? "https://api.telegram.org"; // 测试钩子：指 fixture server
  return {
    name: "telegram",
    async send(_target, payload) {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 30_000);
      try {
        const res = await fetch(`${apiBase}/bot${token}/sendMessage`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            chat_id: chatId,
            text: `${payload.title}\n${payload.body}\n${payload.url}`,
            disable_web_page_preview: true,
          }),
          signal: ctl.signal,
        });
        if (!res.ok) throw new Error(`telegram HTTP ${res.status}`);
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
