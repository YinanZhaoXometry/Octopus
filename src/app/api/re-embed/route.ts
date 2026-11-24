import { NextResponse } from "next/server";
import { openDb, defaultDbPath } from "@/shared/db/connection";
import { submitReembed } from "@/modules/command/submit";

export const dynamic = "force-dynamic";

/** epic-7 票 02：手动补算（embedding IS NULL 条目重嵌）。幂等（同分钟去重）。 */
export async function POST() {
  const d = openDb(defaultDbPath());
  try {
    const r = submitReembed(d, new Date().toISOString());
    return NextResponse.json(r, { status: r.queued ? 202 : 200 });
  } finally {
    d.close();
  }
}
