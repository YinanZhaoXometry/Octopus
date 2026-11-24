import { NextResponse } from "next/server";
import { openDb, defaultDbPath } from "@/shared/db/connection";
import { listSources, createSource, unhealthyCount } from "@/modules/sources/config";
import type { SourceKind } from "@/shared/db/schema";

export const dynamic = "force-dynamic";

function db() {
  return openDb(defaultDbPath());
}

export function GET() {
  const d = db();
  try {
    return NextResponse.json({ sources: listSources(d), unhealthy: unhealthyCount(d) });
  } finally {
    d.close();
  }
}

export async function POST(req: Request) {
  const body = (await req.json()) as { kind?: string; title?: string; url?: string };
  if (!body.kind || !body.title || !body.url) {
    return NextResponse.json({ error: "kind/title/url 必填" }, { status: 400 });
  }
  const d = db();
  try {
    const created = createSource(d, {
      kind: body.kind as SourceKind,
      title: body.title,
      url: body.url,
      now: new Date().toISOString(),
    });
    return NextResponse.json(created, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 400 });
  } finally {
    d.close();
  }
}
