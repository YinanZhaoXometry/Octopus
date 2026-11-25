import { NextResponse } from "next/server";
import { openDb, defaultDbPath } from "@/shared/db/connection";
import { getCards, getRoleThreshold } from "@/modules/command/deckState";

export const dynamic = "force-dynamic";

/** 战区卡片（R1/R2）：filtered 不出；无评估行=待评估。 */
export async function GET(req: Request) {
  const roleId = new URL(req.url).searchParams.get("roleId");
  if (!roleId) return NextResponse.json({ error: "roleId 必填" }, { status: 400 });
  const d = openDb(defaultDbPath());
  try {
    return NextResponse.json({ cards: getCards(d, roleId), threshold: getRoleThreshold(d, roleId) });
  } finally {
    d.close();
  }
}
