import { describe, it, expect, afterEach } from "vitest";
import { createServer, type Server } from "node:http";

// 缝 A：Bark/Telegram 适配器（epic-10 票 01）——真 HTTP fixture server 断言请求形状。
function fixtureServer(handler: (res: import("node:http").ServerResponse, body: string) => void) {
  const bodies: string[] = [];
  const server: Server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      bodies.push(raw);
      handler(res, raw);
    });
  });
  const listen = () =>
    new Promise<number>((ok) => server.listen(0, "127.0.0.1", () => ok((server.address() as { port: number }).port)));
  return { server, bodies, listen };
}

const PAYLOAD = { title: "求职幕僚 · 高优情报", body: "立即跟进", url: "http://localhost:3000/?theater=r1&item=i1" };

function clearEnv(): void {
  delete process.env.BARK_URL;
  delete process.env.TELEGRAM_BOT_TOKEN;
  delete process.env.TELEGRAM_CHAT_ID;
  delete process.env.TELEGRAM_API_BASE;
}

describe("Bark 适配器（epic-10 票 01）", () => {
  afterEach(clearEnv);

  it("POST BARK_URL JSON {title,body,url}；env 缺项 → null", async () => {
    process.env.BARK_URL = "";
    const { createBarkPush } = await import("../src/shared/ports/push/bark");
    expect(createBarkPush()).toBeNull(); // 空串同缺项

    const f = fixtureServer((res, body) => {
      res.writeHead(200);
      res.end();
      expect(JSON.parse(body)).toEqual(PAYLOAD);
    });
    process.env.BARK_URL = `http://127.0.0.1:${await f.listen()}`;
    const { createBarkPush: again } = await import("../src/shared/ports/push/bark");
    const bark = again()!;
    expect(bark.name).toBe("bark");
    await bark.send("", PAYLOAD);
    expect(f.bodies).toHaveLength(1);
    f.server.close();
  });

  it("非 2xx → 抛错（通知面接通道级失败）", async () => {
    const f = fixtureServer((res) => {
      res.writeHead(500);
      res.end();
    });
    process.env.BARK_URL = `http://127.0.0.1:${await f.listen()}`;
    const { createBarkPush } = await import("../src/shared/ports/push/bark");
    await expect(createBarkPush()!.send("", PAYLOAD)).rejects.toThrow("bark HTTP 500");
    f.server.close();
  });
});

describe("Telegram 适配器（epic-10 票 01）", () => {
  afterEach(clearEnv);

  it("POST sendMessage {chat_id, text 三行}；缺 token/chatId → null", async () => {
    process.env.TELEGRAM_BOT_TOKEN = "tok";
    const { createTelegramPush } = await import("../src/shared/ports/push/telegram");
    expect(createTelegramPush()).toBeNull(); // 缺 chatId

    const f = fixtureServer((res, body) => {
      res.writeHead(200);
      res.end();
      const parsed = JSON.parse(body) as { chat_id: string; text: string };
      expect(parsed.chat_id).toBe("42");
      expect(parsed.text).toContain(PAYLOAD.title);
      expect(parsed.text).toContain(PAYLOAD.body);
      expect(parsed.text).toContain(PAYLOAD.url);
    });
    process.env.TELEGRAM_CHAT_ID = "42";
    process.env.TELEGRAM_API_BASE = `http://127.0.0.1:${await f.listen()}`;
    const { createTelegramPush: again } = await import("../src/shared/ports/push/telegram");
    const tg = again()!;
    expect(tg.name).toBe("telegram");
    await tg.send("", PAYLOAD);
    expect(f.bodies).toHaveLength(1);
    f.server.close();
  });
});
