import { NextResponse } from "next/server";
import { ulid } from "ulidx";
import { openDb, defaultDbPath } from "@/shared/db/connection";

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
    d.prepare(
      `INSERT INTO push_subscriptions (id, endpoint, p256dh, auth, created_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth`,
    )
      .run(ulid(), sub.endpoint, sub.keys.p256dh, sub.keys.auth, new Date().toISOString());
    return NextResponse.json({ ok: true }, { status: 201 });
  } finally {
    d.close();
  }
}
