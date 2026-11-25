"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** 管理令牌登录（epic-16）：ADMIN_TOKEN 配置后写接口需凭据；落 httpOnly cookie。 */
export default function LoginPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [msg, setMsg] = useState("");

  async function login() {
    const res = await fetch("/api/auth", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token }),
    });
    if (res.ok) {
      router.push("/");
      return;
    }
    const b = (await res.json().catch(() => ({ error: "登录失败" }))) as { error: string };
    setMsg(b.error);
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 px-4">
      <h1 className="text-lg font-semibold">管理员登录</h1>
      <div className="grid gap-2">
        <Label htmlFor="admin-token">管理令牌</Label>
        <Input
          id="admin-token"
          type="password"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void login();
          }}
        />
      </div>
      {msg ? <p className="text-sm text-red-500">{msg}</p> : null}
      <Button onClick={() => void login()}>登录</Button>
      <p className="text-xs text-muted-foreground">
        仅在 .env 配置了 ADMIN_TOKEN 时需要登录；未配置则无需此页。
      </p>
    </main>
  );
}
