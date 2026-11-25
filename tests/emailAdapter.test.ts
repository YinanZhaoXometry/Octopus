import { describe, it, expect, afterEach } from "vitest";
import nodemailer from "nodemailer";

// 缝 A：jsonTransport 注入（零真网络）——mail 形状断言（epic-15）。
const PAYLOAD = { title: "求职幕僚 · 高优情报", body: "立即跟进", url: "http://localhost:3000/?theater=r1&item=i1" };

function withEnv(): void {
  process.env.SMTP_HOST = "smtp.example.com";
  process.env.SMTP_PORT = "465";
  process.env.SMTP_FROM = "octopus@example.com";
  process.env.SMTP_TO = "owner@example.com";
}

function clearEnv(): void {
  for (const k of ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "SMTP_FROM", "SMTP_TO"]) delete process.env[k];
}

describe("邮件适配器（epic-15）", () => {
  afterEach(clearEnv);

  it("sendMail 形状：from/to/subject/text 含深链/html 含 <a>", async () => {
    withEnv();
    const transport = nodemailer.createTransport({ jsonTransport: true });
    let mail: Record<string, unknown> | undefined;
    (transport as unknown as { sendMail: unknown }).sendMail = async (opts: Record<string, unknown>) => {
      mail = opts;
      return { message: JSON.stringify(opts) };
    };
    const { createEmailPush } = await import("../src/shared/ports/push/email");
    const email = createEmailPush(transport)!;
    await email.send("", PAYLOAD);
    expect(mail?.from).toBe("octopus@example.com");
    expect(mail?.to).toBe("owner@example.com");
    expect(mail?.subject).toBe(PAYLOAD.title);
    expect(String(mail?.text)).toContain(PAYLOAD.url);
    expect(String(mail?.html)).toContain(`href="${PAYLOAD.url}"`);
  });

  it("缺 HOST/FROM/TO → 工厂 null；齐备 → 非 null", async () => {
    const { createEmailPush } = await import("../src/shared/ports/push/email");
    const transport = nodemailer.createTransport({ jsonTransport: true });
    process.env.SMTP_FROM = "a@b";
    expect(createEmailPush(transport)).toBeNull(); // 缺 HOST/TO
    process.env.SMTP_HOST = "smtp.example.com";
    expect(createEmailPush(transport)).toBeNull(); // 缺 TO
    process.env.SMTP_TO = "o@x";
    expect(createEmailPush(transport)).not.toBeNull();
    clearEnv();
  });
});
