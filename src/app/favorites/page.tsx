"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/** 灵感库（R2）：v1 单一收藏列表。 */
interface Row {
  itemId: string;
  title: string;
  createdAt: string;
}

export default function FavoritesPage() {
  const [rows, setRows] = useState<Row[]>([]);

  const load = useCallback(async () => {
    const res = await fetch("/api/favorites");
    const json = (await res.json()) as { favorites: Row[] };
    setRows(json.favorites);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function remove(itemId: string) {
    await fetch(`/api/favorites?itemId=${itemId}`, { method: "DELETE" });
    await load();
  }

  return (
    <main className="mx-auto max-w-4xl p-6">
      <div className="mb-4">
        <h1 className="text-xl font-semibold">灵感库</h1>
        <p className="text-muted-foreground mt-1 text-sm">收藏的情报都在这里（v1 单列）。</p>
      </div>
      {rows.length === 0 ? (
        <p className="text-muted-foreground text-sm">灵感库为空。在指挥台按 `s` 收藏情报，它们会出现在这里。</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>情报</TableHead>
              <TableHead>收藏时间</TableHead>
              <TableHead className="text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.itemId}>
                <TableCell>{r.title}</TableCell>
                <TableCell className="text-muted-foreground text-xs">
                  {new Date(r.createdAt).toLocaleString("zh-CN")}
                </TableCell>
                <TableCell className="text-right">
                  <Button variant="outline" size="sm" onClick={() => remove(r.itemId)}>
                    取消收藏
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </main>
  );
}
