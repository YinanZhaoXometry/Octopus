import { NextResponse } from "next/server";
import { openDb, defaultDbPath } from "@/shared/db/connection";
import { markRead, snooze, unSnooze, toggleFavorite } from "@/modules/command/deckState";

export const dynamic = "force-dynamic";

/** 卡片状态操作（R2）：action = read | snooze | unsnooze | favorite（幂等；favorite 翻转）。 */
export async function POST(req: Request) {
  const b = (await req.json()) as { itemId?: string; roleId?: string; action?: string };
  if (!b.itemId || !b.roleId || !b.action) {
    return NextResponse.json({ error: "itemId/roleId/action 必填" }, { status: 400 });
  }
  const d = openDb(defaultDbPath());
  const now = new Date().toISOString();
  try {
    switch (b.action) {
      case "read":
        markRead(d, b.itemId, b.roleId, now);
        break;
      case "snooze":
        snooze(d, b.itemId, b.roleId, now);
        break;
      case "unsnooze":
        unSnooze(d, b.itemId, b.roleId);
        break;
      case "favorite": {
        const r = toggleFavorite(d, b.itemId, now);
        return NextResponse.json(r);
      }
      default:
        return NextResponse.json({ error: "未知 action" }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } finally {
    d.close();
  }
}
