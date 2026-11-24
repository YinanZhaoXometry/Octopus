import { NextResponse } from "next/server";
import { createWebPush } from "@/shared/ports/push/webpush";

export const dynamic = "force-dynamic";

/** 浏览器订阅流程第一步：拿 VAPID 公钥（无 key → 503 明确关闭）。 */
export function GET() {
  const push = createWebPush();
  if (!push) {
    return NextResponse.json(
      { error: "推送未配置（缺 VAPID key）。高优情报仍计入角标。", code: "push-not-configured" },
      { status: 503 },
    );
  }
  return NextResponse.json({ publicKey: push.publicKey });
}
