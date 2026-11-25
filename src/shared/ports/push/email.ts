import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";
import type { PushPort } from "../push";

/**
 * AD-3：邮件推送适配器（epic-15）。SMTP_HOST/SMTP_FROM/SMTP_TO 三必需
 * （SMTP_PORT 默认 465=secure；SMTP_USER/PASS 有才带 auth）；缺必需 → 工厂 null。
 * transportOverride：测试注入（jsonTransport 零真网络）；生产省略即 createTransport。
 */
export function createEmailPush(transportOverride?: Transporter): (PushPort & { name: "email" }) | null {
  const host = process.env.SMTP_HOST;
  const from = process.env.SMTP_FROM;
  const to = process.env.SMTP_TO;
  if (!host || !from || !to) return null;
  const port = Number(process.env.SMTP_PORT ?? 465);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const transport = transportOverride ?? nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    ...(user && pass ? { auth: { user, pass } } : {}),
  });
  return {
    name: "email",
    async send(_target, payload) {
      await transport.sendMail({
        from,
        to,
        subject: payload.title,
        text: `${payload.body}\n\n${payload.url}`,
        html: `<p>${payload.body}</p><p><a href="${payload.url}">打开情报</a></p>`,
      });
    },
  };
}
