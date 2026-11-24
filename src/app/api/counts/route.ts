import { NextResponse } from "next/server";
import { openDb, defaultDbPath } from "@/shared/db/connection";
import { unhealthyCount } from "@/modules/sources/config";
import { listRoles } from "@/modules/roles/service";

export const dynamic = "force-dynamic";

/**
 * AD-15 轮询通道（30s，客户端驱动）：真形状端点。
 * epic-4 前半：highUnread 全 0（评估未存在，后半填真值）；sourceUnhealthy 是真值（epic-2）。
 */
export function GET() {
  const d = openDb(defaultDbPath());
  try {
    const theaters: Record<string, { highUnread: number }> = {};
    for (const r of listRoles(d, { activeOnly: true })) theaters[r.id] = { highUnread: 0 };
    return NextResponse.json({
      theaters,
      sourceUnhealthy: unhealthyCount(d),
      generatedAt: new Date().toISOString(),
    });
  } finally {
    d.close();
  }
}
