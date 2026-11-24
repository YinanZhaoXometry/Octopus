import { NextResponse } from "next/server";
import { openDb, defaultDbPath } from "@/shared/db/connection";
import { getPreference, setPreference } from "@/modules/command/deckState";

export const dynamic = "force-dynamic";

const DND_RE = /^\d{2}:\d{2}-\d{2}:\d{2}$/;

/** 设置（FR-26）：免打扰窗口（preferences，AD-13）。 */
export function GET() {
  const d = openDb(defaultDbPath());
  try {
    return NextResponse.json({ dnd: getPreference(d, "dnd") ?? "23:00-08:00" });
  } finally {
    d.close();
  }
}

export async function PUT(req: Request) {
  const b = (await req.json()) as { dnd?: string };
  if (!b.dnd || !DND_RE.test(b.dnd)) {
    return NextResponse.json({ error: "dnd 须为 HH:MM-HH:MM" }, { status: 400 });
  }
  const d = openDb(defaultDbPath());
  try {
    setPreference(d, "dnd", b.dnd);
    return NextResponse.json({ ok: true });
  } finally {
    d.close();
  }
}
