import { describe, it, expect, vi, afterEach } from "vitest";

describe("adminGuard 守卫判定", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("ADMIN_TOKEN 未配置：写方法也直通（localhost 信任模型）", async () => {
    const { guardDecision } = await import("../src/shared/platform/adminGuard");
    expect(await guardDecision("POST", "", null, undefined)).toBe("pass");
    expect(await guardDecision("DELETE", "", null, undefined)).toBe("pass");
  });

  it("读方法永不拦（配置态也一样）", async () => {
    const { guardDecision } = await import("../src/shared/platform/adminGuard");
    expect(await guardDecision("GET", "secret", null, undefined)).toBe("pass");
    expect(await guardDecision("HEAD", "secret", null, undefined)).toBe("pass");
  });

  it("配置态：无凭据写方法=denied；方法大小写不敏感", async () => {
    const { guardDecision } = await import("../src/shared/platform/adminGuard");
    expect(await guardDecision("POST", "secret", null, undefined)).toBe("denied");
    expect(await guardDecision("put", "secret", null, undefined)).toBe("denied");
    expect(await guardDecision("patch", "secret", null, undefined)).toBe("denied");
    expect(await guardDecision("delete", "secret", null, undefined)).toBe("denied");
  });

  it("配置态：header 或 cookie 匹配任一=pass；错值=denied", async () => {
    const { guardDecision } = await import("../src/shared/platform/adminGuard");
    expect(await guardDecision("POST", "secret", "secret", undefined)).toBe("pass");
    expect(await guardDecision("POST", "secret", null, "secret")).toBe("pass");
    expect(await guardDecision("POST", "secret", "wrong", "also-wrong")).toBe("denied");
    // header 在场优先（空串 header 视为缺席，回退 cookie）
    expect(await guardDecision("POST", "secret", "", "secret")).toBe("pass");
    expect(await guardDecision("POST", "secret", null, "")).toBe("denied");
  });

  it("tokensMatch：等值 true / 异值 false / 不等长不抛（sha256 定长后比较）", async () => {
    const { tokensMatch } = await import("../src/shared/platform/adminGuard");
    expect(await tokensMatch("abc", "abc")).toBe(true);
    expect(await tokensMatch("abc", "xyz")).toBe(false);
    expect(await tokensMatch("a".repeat(100), "b")).toBe(false);
  });

  it("middlewareDecision：/api/auth 豁免（登录 POST 不死锁），其余直通", async () => {
    const { middlewareDecision } = await import("../src/shared/platform/adminGuard");
    expect(await middlewareDecision("/api/auth", "POST", "secret", null, undefined)).toBe("pass");
    expect(await middlewareDecision("/api/auth/logout-not", "POST", "secret", null, undefined)).toBe("denied");
    expect(await middlewareDecision("/api/roles", "POST", "secret", "secret", undefined)).toBe("pass");
    expect(await middlewareDecision("/api/roles", "GET", "secret", null, undefined)).toBe("pass");
  });
});

describe("/api/auth 路由", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("ADMIN_TOKEN 未配置：POST 400（守卫未启用，不落 cookie）", async () => {
    vi.stubEnv("ADMIN_TOKEN", "");
    const { POST } = await import("../src/app/api/auth/route");
    const res = await POST(new Request("http://localhost/api/auth", {
      method: "POST",
      body: JSON.stringify({ token: "anything" }),
    }));
    expect(res.status).toBe(400);
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("令牌不符：401", async () => {
    vi.stubEnv("ADMIN_TOKEN", "secret");
    const { POST } = await import("../src/app/api/auth/route");
    const res = await POST(new Request("http://localhost/api/auth", {
      method: "POST",
      body: JSON.stringify({ token: "wrong" }),
    }));
    expect(res.status).toBe(401);
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("令牌匹配：200 + httpOnly strict cookie", async () => {
    vi.stubEnv("ADMIN_TOKEN", "secret");
    const { POST } = await import("../src/app/api/auth/route");
    const res = await POST(new Request("http://localhost/api/auth", {
      method: "POST",
      body: JSON.stringify({ token: "secret" }),
    }));
    expect(res.status).toBe(200);
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("admin_token=secret");
    expect(cookie.toLowerCase()).toContain("httponly");
    expect(cookie.toLowerCase()).toContain("samesite=strict");
  });

  it("非法 body：401（不抛 500）", async () => {
    vi.stubEnv("ADMIN_TOKEN", "secret");
    const { POST } = await import("../src/app/api/auth/route");
    const res = await POST(new Request("http://localhost/api/auth", {
      method: "POST",
      body: "not-json",
    }));
    expect(res.status).toBe(401);
  });

  it("DELETE 登出：清 cookie（maxAge=0）", async () => {
    vi.stubEnv("ADMIN_TOKEN", "secret");
    const { DELETE } = await import("../src/app/api/auth/route");
    const res = await DELETE();
    expect(res.status).toBe(200);
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("admin_token=");
    expect(cookie.toLowerCase()).toContain("max-age=0");
  });
});
