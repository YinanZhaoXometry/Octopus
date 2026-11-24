import { NextResponse } from "next/server";
import { openDb, defaultDbPath } from "@/shared/db/connection";
import { archiveRole, restoreRole } from "@/modules/roles/service";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = (await req.json()) as { action?: string };
  const d = db();
  try {
    const now = new Date().toISOString();
    if (body.action === "archive") archiveRole(d, id, now);
    else if (body.action === "restore") restoreRole(d, id, now);
    else return NextResponse.json({ error: "action 须为 archive|restore" }, { status: 400 });
    return NextResponse.json({ ok: true });
  } finally {
    d.close();
  }
}

function db() {
  return openDb(defaultDbPath());
}
