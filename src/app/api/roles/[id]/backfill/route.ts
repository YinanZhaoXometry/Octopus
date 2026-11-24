import { NextResponse } from "next/server";
import { openDb, defaultDbPath } from "@/shared/db/connection";
import { submitBackfill, backfillStatus } from "@/modules/command/submit";

export const dynamic = "force-dynamic";

/** FR-12：白盒抽屉 [重新评估过去 24 小时]。POST=触发（幂等）；GET=进度（FR-13）。 */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const d = openDb(defaultDbPath());
  try {
    const r = submitBackfill(d, id, new Date().toISOString());
    return NextResponse.json(r, { status: r.queued ? 202 : 200 });
  } finally {
    d.close();
  }
}

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const d = openDb(defaultDbPath());
  try {
    return NextResponse.json(backfillStatus(d, id, new Date().toISOString()));
  } finally {
    d.close();
  }
}
