"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** 设置（FR-26 免打扰窗口；归档恢复在 /roles 列表页）。 */
export default function SettingsPage() {
  const [dnd, setDnd] = useState("23:00-08:00");
  const [saved, setSaved] = useState("");
  const [pushMsg, setPushMsg] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/preferences");
    setDnd(((await res.json()) as { dnd: string }).dnd);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    const res = await fetch("/api/preferences", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ dnd }),
    });
    setSaved(res.ok ? "已保存。" : "格式须为 HH:MM-HH:MM。");
  }

  async function enablePush() {
    const res = await fetch("/api/push/public-key");
    if (!res.ok) {
      setPushMsg("推送未配置（缺 VAPID key）。");
      return;
    }
    const { publicKey } = (await res.json()) as { publicKey: string };
    const reg = await navigator.serviceWorker.register("/sw.js");
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: publicKey,
    });
    const r2 = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(sub.toJSON()),
    });
    setPushMsg(r2.ok ? "已订阅推送。" : "订阅失败。");
  }

  return (
    <main className="mx-auto max-w-4xl p-4 md:p-6">
      <h1 className="text-xl font-semibold">设置</h1>
      <div className="mt-6 space-y-6">
        <div className="space-y-2">
          <Label htmlFor="dnd">免打扰窗口（LOCAL_TZ，静默不补推、角标保留）</Label>
          <div className="flex items-center gap-2">
            <Input id="dnd" value={dnd} onChange={(e) => setDnd(e.target.value)} className="w-40 font-mono" />
            <Button onClick={save}>保存</Button>
            {saved && <span className="text-muted-foreground text-sm">{saved}</span>}
          </div>
          <p className="text-muted-foreground text-xs">默认 23:00–08:00。窗口内高优仍计角标，不推送、次日不补推（FR-26）。</p>
        </div>
        <div className="space-y-2">
          <Label>推送通知</Label>
          <div className="flex items-center gap-2">
            <Button onClick={enablePush}>启用浏览器推送</Button>
            {pushMsg && <span className="text-muted-foreground text-sm">{pushMsg}</span>}
          </div>
          <p className="text-muted-foreground text-xs">需要已配置 VAPID key（见 .env.example）。高优首达推一次，点击跳对应战区（FR-25）。</p>
        </div>
        <div className="space-y-2">
          <Label>归档的幕僚</Label>
          <p className="text-muted-foreground text-sm">
            恢复入口在 <a href="/roles" className="underline">幕僚页</a> 列表底部（FR-11，历史数据永久保留）。
          </p>
        </div>
      </div>
    </main>
  );
}
