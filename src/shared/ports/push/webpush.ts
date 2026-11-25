import { sendNotification } from "web-push";
import type { PushPort } from "../push";

/**
 * AD-3：推送适配器（Web Push，FR-25）。无 VAPID key → 工厂返回 null
 * ——通知阶段只记日志不写 notifications 行（恢复后仅对新评估生效，memlog 2026-11-24 释疑）。
 * target = push subscription JSON（command 注册面写入 push_subscriptions）。
 */
export function createWebPush(): (PushPort & { publicKey: string }) | null {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return null;
  return {
    name: "webpush" as const,
    publicKey,
    async send(target: string, payload: { title: string; body: string; url: string }) {
      await sendNotification(
        JSON.parse(target),
        JSON.stringify(payload),
        { vapidDetails: { subject: "mailto:octopus@local", publicKey, privateKey } },
      );
    },
  };
}
