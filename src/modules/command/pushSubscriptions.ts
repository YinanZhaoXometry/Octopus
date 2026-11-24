import { ulid } from "ulidx";
import type { Db } from "../../shared/db/connection";

/**
 * 推送订阅注册面（epic-5 释疑行）：command 写 push_subscriptions（endpoint UK 幂等 upsert）。
 * pipeline 只读（通知阶段取订阅）。设备注册=配置面，写经 command 模块正门（AD-5/AD-18②）。
 */

export interface PushSubscriptionInput {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export function upsertSubscription(db: Db, sub: PushSubscriptionInput, now: string): void {
  db.prepare(
    `INSERT INTO push_subscriptions (id, endpoint, p256dh, auth, created_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth`,
  ).run(ulid(), sub.endpoint, sub.p256dh, sub.auth, now);
}
