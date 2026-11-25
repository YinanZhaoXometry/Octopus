import { NextResponse } from "next/server";
import { openDb, defaultDbPath } from "@/shared/db/connection";
import { setFavoriteMeta, unFavorite } from "@/modules/command/deckState";

export const dynamic = "force-dynamic";

/** 灵感库（R2）：收藏列表。 */
export function GET() {
  const d = openDb(defaultDbPath());
  try {
    const rows = d
      .prepare(
        "SELECT f.item_id AS itemId, COALESCE(i.title, f.item_id) AS title, f.created_at AS createdAt, f.note AS note, f.tags AS tags FROM favorites f LEFT JOIN items i ON i.id = f.item_id ORDER BY f.created_at DESC",
      )
      .all() as Array<Record<string, unknown>>;
    return NextResponse.json({
      favorites: rows.map((r: Record<string, unknown>) => ({ ...r, tags: r.tags ? (JSON.parse(r.tags as string) as string[]) : [] })),
    });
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

/** 结构化整理（epic-12）：note/tags 内联编辑（PATCH，itemId 必填）。 */
export async function PATCH(req: Request) {
  const b = (await req.json()) as { itemId?: string; note?: string; tags?: string[] };
  if (!b.itemId) return NextResponse.json({ error: "itemId 必填" }, { status: 400 });
  const d = openDb(defaultDbPath());
  try {
    const ok = setFavoriteMeta(d, b.itemId, String(b.note ?? ""), Array.isArray(b.tags) ? b.tags.filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim()) : []);
    return NextResponse.json({ ok }, { status: ok ? 200 : 404 });
  } finally {
    d.close();
  }
}
