import { NextResponse } from "next/server";
import { openDb, defaultDbPath } from "@/shared/db/connection";
import { upsertSubscription } from "@/modules/command/pushSubscriptions";

export const dynamic = "force-dynamic";

/** 推送订阅注册（FR-25）：command 写 push_subscriptions（endpoint UK 幂等）。 */
export async function POST(req: Request) {
  const sub = (await req.json()) as {
    endpoint?: string;
    keys?: { p256dh?: string; auth?: string };
  };
  if (!sub.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) {
    return NextResponse.json({ error: "subscription 形状不完整" }, { status: 400 });
  }
  const d = openDb(defaultDbPath());
  try {
    upsertSubscription(d, { endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth }, new Date().toISOString());
    return NextResponse.json({ ok: true }, { status: 201 });
  } finally {
    d.close();
  }
}
