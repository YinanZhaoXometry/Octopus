import { NextResponse } from "next/server";
import { openDb, defaultDbPath } from "@/shared/db/connection";
import { submitReEvaluate } from "@/modules/command/submit";

export const dynamic = "force-dynamic";

/** FR-22 手动重评：待处理卡片的入口（回执命中免费 / failed|unknown 重发）。 */
export async function POST(req: Request) {
  const b = (await req.json()) as { itemId?: string; roleId?: string };
  if (!b.itemId || !b.roleId) return NextResponse.json({ error: "itemId/roleId 必填" }, { status: 400 });
  const d = openDb(defaultDbPath());
  try {
    return NextResponse.json(submitReEvaluate(d, b.itemId, b.roleId, new Date().toISOString()), { status: 202 });
  } finally {
    d.close();
  }
}
