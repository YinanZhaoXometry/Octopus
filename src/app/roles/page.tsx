"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { compilePrompt } from "@/modules/roles/compile";

// FR-10：草稿只存在于本组件 state——刷新即弃，服务端无草稿态。
interface Draft {
  id?: string;
  name: string;
  goal: string;
  inclusion_rules: string;
  noise_rules: string;
  noise_keywords: string; // 换行分隔
  report_format: string;
  quick_actions: string; // 逗号分隔
  score_threshold: string; // 空串=全局 4（epic-11）
  prompt_overridden: boolean;
  compiled_system_prompt: string;
}

interface RoleRow {
  scoreThreshold: number | null;
  id: string;
  name: string;
  goal: string;
  hotkey: number | null;
  isActive: boolean;
  promptOverridden: boolean;
  promptVersion: string;
  inclusionRules: string;
  noiseRules: string;
  noiseKeywords: string;
  reportFormat: string;
}

const emptyDraft: Draft = {
  name: "",
  goal: "",
  inclusion_rules: "",
  noise_rules: "",
  noise_keywords: "",
  report_format: "",
  quick_actions: "",
  score_threshold: "",
  prompt_overridden: false,
  compiled_system_prompt: "",
};

export default function RolesPage() {
  // useSearchParams 需 Suspense 边界（Next 静态预渲染约束）
  return (
    <Suspense fallback={<main className="mx-auto max-w-4xl p-4 md:p-6" aria-busy="true"><div className="h-8 animate-pulse rounded bg-muted" /></main>}>
      <RolesInner />
    </Suspense>
  );
}

function RolesInner() {
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [creating, setCreating] = useState(false);
  const [whitebox, setWhitebox] = useState<Draft | null>(null);
  const [twoFields, setTwoFields] = useState({ name: "", goal: "" });
  const [genError, setGenError] = useState("");
  const [generating, setGenerating] = useState(false);
  const [view, setView] = useState<"form" | "prompt">("form");
  const [bfMsg, setBfMsg] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/roles");
    const json = (await res.json()) as { roles: RoleRow[] };
    setRoles(json.roles);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // FR-7 降噪直通（指挥台 `n` 深链）：打开白盒并聚焦降噪红线，≤2 次交互
  const params = useSearchParams();
  useEffect(() => {
    const editId = params.get("edit");
    if (!editId) return;
    const focusNoise = params.get("focus") === "noise";
    const tryOpen = (tries: number) => {
      const row = roles.find((r) => r.id === editId);
      if (row) {
        editRole(row);
        if (focusNoise) {
          setTimeout(() => (document.querySelector('[data-field="noise"]') as HTMLElement | null)?.focus(), 80);
        }
        window.history.replaceState({}, "", window.location.pathname);
      } else if (tries > 0) {
        setTimeout(() => tryOpen(tries - 1), 200);
      }
    };
    tryOpen(10);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roles, params]);

  async function generateDraft() {
    setGenerating(true);
    setGenError("");
    try {
      const res = await fetch("/api/roles", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(twoFields),
      });
      const json = (await res.json()) as {
        draft?: {
          inclusion_rules?: string;
          noise_rules?: string;
          noise_keywords?: string[];
          report_format?: string;
          quick_actions?: string[];
        };
        error?: string;
      };
      if (!res.ok || !json.draft) {
        setGenError(json.error ?? "生成失败");
        return;
      }
      setWhitebox({
        ...emptyDraft,
        name: twoFields.name,
        goal: twoFields.goal,
        inclusion_rules: json.draft.inclusion_rules ?? "",
        noise_rules: json.draft.noise_rules ?? "",
        noise_keywords: (json.draft.noise_keywords ?? []).join("\n"),
        report_format: json.draft.report_format ?? "",
        quick_actions: (json.draft.quick_actions ?? []).join("，"),
      });
      setCreating(false);
      setView("form");
    } finally {
      setGenerating(false);
    }
  }

  function manualDraft() {
    setWhitebox({ ...emptyDraft, name: twoFields.name, goal: twoFields.goal });
    setCreating(false);
    setGenError("");
    setView("form");
  }

  function editRole(row: RoleRow) {
    setWhitebox({
      id: row.id,
      name: row.name,
      goal: row.goal,
      inclusion_rules: row.inclusionRules,
      noise_rules: row.noiseRules,
      noise_keywords: row.noiseKeywords,
      report_format: row.reportFormat,
      score_threshold: row.scoreThreshold === null || row.scoreThreshold === undefined ? "" : String(row.scoreThreshold),
      quick_actions: "",
      prompt_overridden: row.promptOverridden,
      compiled_system_prompt: "",
    });
    setView("form");
  }

  // FR-10 双视图同源：表单改动实时反映到 Prompt 视图（未手改时）
  const compiledPreview = whitebox
    ? whitebox.prompt_overridden
      ? whitebox.compiled_system_prompt
      : compilePrompt({
          name: whitebox.name,
          goal: whitebox.goal,
          inclusionRules: whitebox.inclusion_rules,
          noiseRules: whitebox.noise_rules,
          noiseKeywords: whitebox.noise_keywords,
          reportFormat: whitebox.report_format,
        })
    : "";

  async function save() {
    if (!whitebox) return;
    const res = await fetch("/api/roles", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...whitebox,
        compiled_system_prompt: compiledPreview,
      }),
    });
    if (res.ok) {
      setWhitebox(null);
      await load();
    }
  }

  async function lifecycle(row: RoleRow, action: "archive" | "restore") {
    if (action === "archive" && !confirm(`归档「${row.name}」？退出导航与评估，历史保留，热键释放。`)) return;
    await fetch(`/api/roles/${row.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action }),
    });
    await load();
  }

  const active = roles.filter((r) => r.isActive);
  const archived = roles.filter((r) => !r.isActive);

  return (
    <main className="mx-auto max-w-4xl p-4 md:p-6">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-semibold">幕僚（角色）</h1>
        <Button
          onClick={() => {
            setTwoFields({ name: "", goal: "" });
            setGenError("");
            setCreating(true);
          }}
        >
          + 新建角色
        </Button>
      </div>

      <div className="space-y-2">
        {active.length === 0 && (
          <p className="text-muted-foreground text-sm">还没有活跃幕僚——点「+ 新建角色」，两句话开工。</p>
        )}
        {active.map((r) => (
          <div key={r.id} className="flex items-center gap-3 rounded-md border p-3">
            {r.hotkey && <Badge variant="secondary">{r.hotkey}</Badge>}
            <div className="min-w-0 flex-1">
              <div className="font-medium">
                {r.name}
                {r.promptOverridden && <span className="text-muted-foreground ml-2 text-xs">手改 Prompt · v{r.promptVersion}</span>}
              </div>
              <div className="text-muted-foreground truncate text-xs">{r.goal}</div>
            </div>
            <Button variant="outline" size="sm" onClick={() => editRole(r)}>
              白盒编辑
            </Button>
            <Button variant="outline" size="sm" onClick={() => lifecycle(r, "archive")}>
              归档
            </Button>
          </div>
        ))}
      </div>

      {archived.length > 0 && (
        <>
          <h2 className="mt-6 mb-2 text-sm font-medium text-muted-foreground">已归档（历史保留，可恢复）</h2>
          <div className="space-y-2">
            {archived.map((r) => (
              <div key={r.id} className="text-muted-foreground flex items-center gap-3 rounded-md border border-dashed p-3">
                <div className="min-w-0 flex-1">
                  <span className="font-medium">{r.name}</span>
                  <span className="ml-2 text-xs">{r.goal}</span>
                </div>
                <Button variant="outline" size="sm" onClick={() => lifecycle(r, "restore")}>
                  恢复
                </Button>
              </div>
            ))}
          </div>
        </>
      )}

      {/* FR-8 两字段极简创建 */}
      <Dialog
        open={creating}
        onOpenChange={(o) => {
          if (!o) setCreating(false);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>新建角色（两句话开工）</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="r-name">名称</Label>
              <Input id="r-name" value={twoFields.name} onChange={(e) => setTwoFields({ ...twoFields, name: e.target.value })} placeholder="求职幕僚" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="r-goal">一句话核心诉求</Label>
              <Input id="r-goal" value={twoFields.goal} onChange={(e) => setTwoFields({ ...twoFields, goal: e.target.value })} placeholder="盯住后端与 AI 基础设施的招聘信号" />
            </div>
            {genError && (
              <p className="text-destructive text-sm">
                {genError}
                <button className="ml-2 underline" onClick={manualDraft}>
                  手动起草
                </button>
              </p>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={manualDraft} disabled={!twoFields.name || !twoFields.goal}>
              手动起草
            </Button>
            <Button onClick={generateDraft} disabled={!twoFields.name || !twoFields.goal || generating}>
              {generating ? "参谋长生成中…" : "参谋长生草稿"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* FR-10 白盒抽屉：表单 ⇄ Prompt 双视图同源 */}
      <Dialog
        open={whitebox !== null}
        onOpenChange={(o) => {
          if (!o) setWhitebox(null);
        }}
      >
        <DialogContent className="max-w-[calc(100vw-2rem)] md:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              白盒{whitebox?.id ? "编辑" : "草稿"}——{whitebox?.name}
              <span className="text-muted-foreground ml-2 text-xs">保存前不生效（刷新即弃）</span>
            </DialogTitle>
          </DialogHeader>
          <div className="mb-2 flex gap-2">
            <Button variant={view === "form" ? "default" : "outline"} size="sm" onClick={() => setView("form")}>
              表单规则
            </Button>
            <Button variant={view === "prompt" ? "default" : "outline"} size="sm" onClick={() => setView("prompt")}>
              System Prompt {whitebox?.prompt_overridden && "（手改）"}
            </Button>
          </div>

          {view === "form" ? (
            <div className="space-y-3">
              <div className="space-y-1">
                <Label>收录标准（关注信号）</Label>
                <textarea
                  className="h-20 w-full rounded-md border bg-transparent p-2 text-sm"
                  value={whitebox?.inclusion_rules ?? ""}
                  onChange={(e) => setWhitebox((w) => (w ? { ...w, inclusion_rules: e.target.value } : w))}
                />
              </div>
              <div className="space-y-1">
                <Label>降噪红线（过滤规则）</Label>
                <textarea
                  data-field="noise"
                  className="h-16 w-full rounded-md border bg-transparent p-2 text-sm"
                  value={whitebox?.noise_rules ?? ""}
                  onChange={(e) => setWhitebox((w) => (w ? { ...w, noise_rules: e.target.value } : w))}
                />
              </div>
              <div className="space-y-1">
                <Label>粗筛词表（每行一个）</Label>
                <textarea
                  className="h-16 w-full rounded-md border bg-transparent p-2 text-sm"
                  value={whitebox?.noise_keywords ?? ""}
                  onChange={(e) => setWhitebox((w) => (w ? { ...w, noise_keywords: e.target.value } : w))}
                />
              </div>
              <div className="space-y-1">
                <Label>汇报格式（批注模板）</Label>
                <textarea
                  className="h-16 w-full rounded-md border bg-transparent p-2 text-sm"
                  value={whitebox?.report_format ?? ""}
                  onChange={(e) => setWhitebox((w) => (w ? { ...w, report_format: e.target.value } : w))}
                />
              </div>
              <div className="space-y-1">
                <Label>快捷操作建议（逗号分隔）</Label>
                <Input
                  value={whitebox?.quick_actions ?? ""}
                  onChange={(e) => setWhitebox((w) => (w ? { ...w, quick_actions: e.target.value } : w))}
                />
              </div>
              <div className="space-y-1">
                <Label>高优阈值（2~5，留空=全局 4）</Label>
                <Input
                  type="number" min={2} max={5}
                  value={whitebox?.score_threshold ?? ""}
                  onChange={(e) => setWhitebox((w) => (w ? { ...w, score_threshold: e.target.value } : w))}
                />
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {whitebox?.prompt_overridden && (
                <p className="text-warning text-xs">手改模式：表单改动不再自动覆盖此 Prompt（AD-9）。改表单请先清空手改。</p>
              )}
              <textarea
                className="h-96 w-full rounded-md border bg-transparent p-2 font-mono text-xs"
                value={compiledPreview}
                onChange={(e) =>
                  setWhitebox((w) =>
                    w ? { ...w, prompt_overridden: true, compiled_system_prompt: e.target.value } : w,
                  )
                }
              />
            </div>
          )}

          <DialogFooter className="gap-2">
            {bfMsg && <span className="text-muted-foreground mr-auto text-xs">{bfMsg}</span>}
            {whitebox?.id && (
              <Button
                variant="secondary"
                onClick={async () => {
                  const res = await fetch(`/api/roles/${whitebox.id}/backfill`, { method: "POST" });
                  const j = (await res.json()) as { queued?: boolean };
                  setBfMsg(j.queued ? "回溯进行中（后台继续，24h 窗口）" : "今日回溯已在队列/已完成（幂等）");
                }}
              >
                重新评估过去 24 小时
              </Button>
            )}
            <Button variant="outline" onClick={() => setWhitebox(null)}>
              放弃（不保存）
            </Button>
            <Button onClick={save}>保存并生效</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
