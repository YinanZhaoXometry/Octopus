import { NextResponse } from "next/server";
import { openDb, defaultDbPath } from "@/shared/db/connection";
import { deckCounts } from "@/modules/command/deckState";

export const dynamic = "force-dynamic";

/** AD-15：轻量计数轮询端点（真值；budgetPaused 供顶栏 budget-warn）。 */
export function GET() {
  const d = openDb(defaultDbPath());
  try {
    return NextResponse.json(deckCounts(d, new Date().toISOString()));
  } finally {
    d.close();
  }
}
