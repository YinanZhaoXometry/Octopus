import { NextResponse } from "next/server";
import { openDb, defaultDbPath } from "@/shared/db/connection";
import { unFavorite } from "@/modules/command/deckState";

export const dynamic = "force-dynamic";

/** 灵感库（R2）：收藏列表。 */
export function GET() {
  const d = openDb(defaultDbPath());
  try {
    const rows = d
      .prepare(
        "SELECT f.item_id AS itemId, COALESCE(i.title, f.item_id) AS title, f.created_at AS createdAt FROM favorites f LEFT JOIN items i ON i.id = f.item_id ORDER BY f.created_at DESC",
      )
      .all();
    return NextResponse.json({ favorites: rows });
  } finally {
    d.close();
  }
}

export async function DELETE(req: Request) {
  const itemId = new URL(req.url).searchParams.get("itemId");
  if (!itemId) return NextResponse.json({ error: "itemId 必填" }, { status: 400 });
  const d = openDb(defaultDbPath());
  try {
    unFavorite(d, itemId);
    return NextResponse.json({ ok: true });
  } finally {
    d.close();
  }
}
