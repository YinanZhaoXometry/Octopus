import { NextResponse } from "next/server";
import { openDb, defaultDbPath } from "@/shared/db/connection";
import { updateSource, deleteSource } from "@/modules/sources/config";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = (await req.json()) as { title?: string; url?: string; isPaused?: boolean };
  const d = db();
  try {
    updateSource(d, id, body);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 400 });
  } finally {
    d.close();
  }
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const d = db();
  try {
    deleteSource(d, id);
    return NextResponse.json({ ok: true });
  } finally {
    d.close();
  }
}

function db() {
  return openDb(defaultDbPath());
}
