import { describe, it, expect } from "vitest";

// AD-6：规范化规则只实现于 shared/db 一处（断言③守位置）。这里测行为本身。
describe("URL 规范化（AD-6）", async () => {
  const { normalizeUrl, urlHash } = await import("../src/shared/db/url");

  it("去尾斜杠、去 fragment、小写 host", () => {
    expect(normalizeUrl("https://Example.com/Blog/Post/#section")).toBe("https://example.com/Blog/Post");
    expect(normalizeUrl("https://example.com/")).toBe("https://example.com/");
  });

  it("剥跟踪参数、参数顺序规范化", () => {
    expect(
      normalizeUrl("https://example.com/p?utm_source=x&utm_medium=y&id=7"),
    ).toBe("https://example.com/p?id=7");
    expect(normalizeUrl("https://example.com/p?b=2&a=1")).toBe("https://example.com/p?a=1&b=2");
  });

  it("HN item URL 的 id 参数保留", () => {
    expect(normalizeUrl("https://news.ycombinator.com/item?id=5")).toBe(
      "https://news.ycombinator.com/item?id=5",
    );
  });

  it("url_hash 稳定且区分（大小写/跟踪参数/尾斜杠不改变哈希）", () => {
    expect(urlHash("https://example.com/a/")).toBe(urlHash("https://example.com/a#top"));
    expect(urlHash("https://example.com/a?utm_source=x")).toBe(urlHash("https://example.com/a"));
    expect(urlHash("https://example.com/a")).not.toBe(urlHash("https://example.com/b"));
  });
});
