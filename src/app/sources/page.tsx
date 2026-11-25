"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface SourceRow {
  id: string;
  kind: string;
  title: string;
  url: string;
  isPaused: boolean;
  isHealthy: boolean;
  consecutiveFailures: number;
  lastOkAt: string | null;
  nextFetchAt: string | null;
}

const KINDS = ["rss", "hackernews", "arxiv"] as const;

export default function SourcesPage() {
  const [rows, setRows] = useState<SourceRow[]>([]);
  const [unhealthy, setUnhealthy] = useState(0);
  const [editing, setEditing] = useState<SourceRow | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ kind: "rss", title: "", url: "" });

  const load = useCallback(async () => {
    const res = await fetch("/api/sources");
    const json = (await res.json()) as { sources: SourceRow[]; unhealthy: number };
    setRows(json.sources);
    setUnhealthy(json.unhealthy);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    if (editing) {
      await fetch(`/api/sources/${editing.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: form.title, url: form.url }),
      });
      setEditing(null);
    } else {
      await fetch("/api/sources", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(form),
      });
      setCreating(false);
    }
    setForm({ kind: "rss", title: "", url: "" });
    await load();
  }

  async function togglePause(row: SourceRow) {
    await fetch(`/api/sources/${row.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ isPaused: !row.isPaused }),
    });
    await load();
  }

  async function remove(row: SourceRow) {
    if (!confirm(`删除源「${row.title}」？已入库的情报会保留。`)) return;
    await fetch(`/api/sources/${row.id}`, { method: "DELETE" });
    await load();
  }

  function openEdit(row: SourceRow) {
    setEditing(row);
    setForm({ kind: row.kind, title: row.title, url: row.url });
  }

  return (
    <main className="mx-auto max-w-4xl p-4 md:p-6">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-semibold">信息源管理</h1>
        <Button onClick={() => setCreating(true)}>添加源</Button>
      </div>

      {unhealthy > 0 && (
        <div className="mb-4 rounded-md border border-destructive/50 bg-destructive/10 px-4 py-2 text-sm text-destructive">
          {unhealthy} 个源不健康（连续失败 ≥5）——抓取可能缺失，检查其 URL 或稍后观察自动复原。
        </div>
      )}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>标题</TableHead>
            <TableHead>类型</TableHead>
            <TableHead>健康</TableHead>
            <TableHead>上次成功</TableHead>
            <TableHead>暂停</TableHead>
            <TableHead className="text-right">操作</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 && (
            <TableRow>
              <TableCell colSpan={6} className="text-center text-muted-foreground">
                还没有订阅源——点「添加源」开始。
              </TableCell>
            </TableRow>
          )}
          {rows.map((row) => (
            <TableRow key={row.id}>
              <TableCell className="max-w-56 truncate" title={row.url}>
                {row.title}
              </TableCell>
              <TableCell>
                <Badge variant="outline">{row.kind}</Badge>
              </TableCell>
              <TableCell>
                {row.isPaused ? (
                  <span className="text-muted-foreground">已暂停</span>
                ) : row.isHealthy ? (
                  <span className="text-green-500">● 健康</span>
                ) : (
                  <span className="text-destructive">
                    ● 不健康（连败 {row.consecutiveFailures}）
                  </span>
                )}
              </TableCell>
              <TableCell className="text-muted-foreground text-xs">
                {row.lastOkAt ? new Date(row.lastOkAt).toLocaleString("zh-CN") : "—"}
              </TableCell>
              <TableCell>
                <Switch checked={row.isPaused} onCheckedChange={() => togglePause(row)} aria-label="暂停" />
              </TableCell>
              <TableCell className="space-x-2 text-right">
                <Button variant="outline" size="sm" onClick={() => openEdit(row)}>
                  编辑
                </Button>
                <Button variant="destructive" size="sm" onClick={() => remove(row)}>
                  删除
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Dialog
        open={creating || editing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCreating(false);
            setEditing(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "编辑源" : "添加源"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="kind">类型</Label>
              <select
                id="kind"
                className="w-full rounded-md border bg-transparent p-2 text-sm"
                value={form.kind}
                disabled={editing !== null}
                onChange={(e) => setForm({ ...form, kind: e.target.value })}
              >
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="title">标题</Label>
              <Input id="title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="url">Feed URL</Label>
              <Input id="url" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://…" />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setCreating(false);
                setEditing(null);
              }}
            >
              取消
            </Button>
            <Button onClick={save} disabled={!form.title || !form.url}>
              保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
