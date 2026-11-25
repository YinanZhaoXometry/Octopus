"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/** 灵感库（R2 + epic-12 结构化）：收藏 = 可检索的行动种子库。 */
interface Row {
  itemId: string;
  title: string;
  createdAt: string;
  note: string | null;
  tags: string[];
}

export default function FavoritesPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null); // 正在内联编辑的 itemId
  const [draftNote, setDraftNote] = useState("");
  const [draftTags, setDraftTags] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/favorites");
    const json = (await res.json()) as { favorites: Row[] };
    setRows(json.favorites);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const allTags = useMemo(() => {
    const s = new Set<string>();
    for (const r of rows) for (const t of r.tags ?? []) s.add(t);
    return [...s].sort();
  }, [rows]);

  const visible = activeTag ? rows.filter((r) => (r.tags ?? []).includes(activeTag)) : rows;

  async function remove(itemId: string) {
    await fetch(`/api/favorites?itemId=${itemId}`, { method: "DELETE" });
    if (editing === itemId) setEditing(null);
    await load();
  }

  function startEdit(r: Row) {
    setEditing(r.itemId);
    setDraftNote(r.note ?? "");
    setDraftTags((r.tags ?? []).join(","));
  }

  async function saveEdit(itemId: string) {
    await fetch("/api/favorites", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ itemId, note: draftNote, tags: draftTags.split(",").map((t) => t.trim()).filter(Boolean) }),
    });
    setEditing(null);
    await load();
  }

  return (
    <main className="mx-auto max-w-4xl p-4 md:p-6">
      <div className="mb-4">
        <h1 className="text-xl font-semibold">灵感库</h1>
        <p className="text-muted-foreground mt-1 text-sm">收藏的情报都在这里——带判断与标签的行动种子（epic-12 结构化）。</p>
      </div>
      {allTags.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <button
            className={`rounded-full border px-3 py-0.5 text-xs ${activeTag === null ? "bg-primary text-primary-foreground" : ""}`}
            onClick={() => setActiveTag(null)}
          >
            全部
          </button>
          {allTags.map((t) => (
            <button
              key={t}
              className={`rounded-full border px-3 py-0.5 text-xs ${activeTag === t ? "bg-primary text-primary-foreground" : ""}`}
              onClick={() => setActiveTag(activeTag === t ? null : t)}
            >
              {t}
            </button>
          ))}
        </div>
      )}
      {rows.length === 0 ? (
        <p className="text-muted-foreground text-sm">灵感库为空。在指挥台按 `s` 收藏情报，它们会出现在这里。</p>
      ) : visible.length === 0 ? (
        <p className="text-muted-foreground text-sm">该标签下暂无收藏。</p>
      ) : (
        <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>情报</TableHead>
              <TableHead>备注 / 标签</TableHead>
              <TableHead>收藏时间</TableHead>
              <TableHead className="text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((r) => (
              <TableRow key={r.itemId}>
                <TableCell className="max-w-xs break-words">{r.title}</TableCell>
                <TableCell className="max-w-xs">
                  {editing === r.itemId ? (
                    <div className="space-y-1">
                      <Input value={draftNote} onChange={(e) => setDraftNote(e.target.value)} placeholder="为什么收藏（一句话）" />
                      <Input value={draftTags} onChange={(e) => setDraftTags(e.target.value)} placeholder="标签（逗号分隔）" />
                      <div className="flex gap-1">
                        <Button size="sm" onClick={() => saveEdit(r.itemId)}>
                          存
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                          取消
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <div className="text-sm">{r.note || <span className="text-muted-foreground">—</span>}</div>
                      <div className="flex flex-wrap gap-1">
                        {(r.tags ?? []).map((t) => (
                          <Badge key={t} variant="secondary" className="cursor-pointer" onClick={() => setActiveTag(t)}>
                            {t}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                </TableCell>
                <TableCell className="text-muted-foreground text-xs">
                  {new Date(r.createdAt).toLocaleString("zh-CN")}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1">
                    {editing === r.itemId ? null : (
                      <Button variant="outline" size="sm" onClick={() => startEdit(r)}>
                        整理
                      </Button>
                    )}
                    <Button variant="outline" size="sm" onClick={() => remove(r.itemId)}>
                      取消收藏
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        </div>
      )}
    </main>
  );
}
