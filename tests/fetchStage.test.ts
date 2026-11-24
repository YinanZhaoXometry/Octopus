import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Db } from "../src/shared/db/connection";

// 缝 A + fixture FetcherPort 注入（AD-3 端口设计意图）：DB 真跑，外部世界喂录好的 RSS。
const NOW = "2026-01-03T00:00:00.000Z";
const FRESH = "2026-01-02T23:00:00.000Z"; // 1h 前
const OLD = "2025-12-30T00:00:00.000Z"; // 96h 前 → AD-17 旧档

const rssFixture = `<?xml version="1.0"?>
<rss version="2.0"><channel><title>T</title>
<item><title>Fresh Post</title><link>https://blog.example.com/fresh</link><pubDate>${FRESH}</pubDate><description>&lt;p&gt;Fresh body &amp;amp; notes&lt;/p&gt;</description></item>
<item><title>Old Post</title><link>https://blog.example.com/old</link><pubDate>${OLD}</pubDate><description>Old body</description></item>
</channel></rss>`;

const rssFixtureLater = rssFixture.replace("Fresh Post", "Fresh Post 2").replace(
  "https://blog.example.com/fresh",
  "https://blog.example.com/fresh2?utm_source=x",
);

let dir: string;
let db: Db;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "octopus-fetch-"));
  const { openDb } = await import("../src/shared/db/connection");
  const { runMigrations } = await import("../src/shared/db/migrate");
  db = openDb(join(dir, "fetch.db"));
  runMigrations(db);
  // 隔离种子源（HN）：stage 测试只看自己加的 fixture 源
  db.exec("UPDATE sources SET is_paused = 1");
});

afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

async function addSource(url: string, paused = false) {
  const { createSource } = await import("../src/modules/sources/config");
  const created = createSource(db, { kind: "rss", title: "Fixture", url, isPaused: paused, now: NOW });
  return { ...created, url };
}

function fixtureFetcher(map: Record<string, string>) {
  return {
    async fetch(url: string) {
      const body = map[url];
      if (body === undefined) throw new Error(`fixture: no mapping for ${url}`);
      return { status: 200, body };
    },
  };
}

function failingFetcher(failUntil: number) {
  let calls = 0;
  return {
    async fetch(_url: string) {
      calls++;
      if (calls <= failUntil) throw new Error("network down");
      return { status: 200, body: rssFixture };
    },
  };
}

describe("fetch.tick stage（R6/FR-18~19 + R5 健康度 + AD-17 旧档准入）", () => {
  it("抓取 → 清洗 → 去重 → 落 raw_entries；>48h 双标记；健康度成功复原", async () => {
    const src = await addSource("https://blog.example.com/rss");
    const { runFetchTick } = await import("../src/modules/pipeline/fetchStage");
    const r = await runFetchTick(db, { fetcher: fixtureFetcher({ [src.url]: rssFixture }), now: NOW });

    expect(r.inserted).toBe(2);
    const rows = db.prepare("SELECT url, title, body_text, published_at, archived_on_arrival FROM raw_entries ORDER BY url").all() as {
      url: string;
      title: string;
      body_text: string;
      published_at: string;
      archived_on_arrival: number;
    }[];
    expect(rows).toHaveLength(2);
    const fresh = rows.find((x) => x.url === "https://blog.example.com/fresh")!;
    const old = rows.find((x) => x.url === "https://blog.example.com/old")!;
    expect(fresh.archived_on_arrival).toBe(0);
    expect(fresh.body_text).toBe("Fresh body & notes"); // 剥 HTML + 解实体
    expect(old.archived_on_arrival).toBe(1); // AD-17：96h 旧档
    const h = db.prepare("SELECT is_healthy, consecutive_failures, last_ok_at FROM source_health WHERE source_id=?").get(src.id) as any;
    expect(h.is_healthy).toBe(1);
    expect(h.consecutive_failures).toBe(0);
    expect(h.last_ok_at).toBe(NOW);
  });

  it("同一 feed 重抓：url_hash 去重零新增（幂等）", async () => {
    const src = await addSource("https://blog.example.com/rss");
    const { runFetchTick } = await import("../src/modules/pipeline/fetchStage");
    const fetcher = fixtureFetcher({ [src.url]: rssFixture });
    await runFetchTick(db, { fetcher, now: NOW });
    const r2 = await runFetchTick(db, { fetcher, now: NOW });
    expect(r2.inserted).toBe(0);
    const n = db.prepare("SELECT COUNT(*) AS n FROM raw_entries").get() as { n: number };
    expect(n.n).toBe(2);
  });

  it("跟踪参数只影响展示 URL 不影响去重：同一文章不同 utm 不重复入库", async () => {
    const src = await addSource("https://blog.example.com/rss");
    const { runFetchTick } = await import("../src/modules/pipeline/fetchStage");
    await runFetchTick(db, { fetcher: fixtureFetcher({ [src.url]: rssFixture }), now: NOW });
    const r = await runFetchTick(db, { fetcher: fixtureFetcher({ [src.url]: rssFixtureLater }), now: NOW });
    expect(r.inserted).toBe(0);
  });

  it("连续失败 5 次 → 不健康；一次成功 → 复原清零；退避指数增长", async () => {
    const src = await addSource("https://blog.example.com/rss");
    const { runFetchTick } = await import("../src/modules/pipeline/fetchStage");
    const fetcher = failingFetcher(5);
    let next = NOW;
    for (let i = 0; i < 5; i++) {
      const r = await runFetchTick(db, { fetcher: fetcher as never, now: next });
      expect(r.failures).toBe(1);
      next = r.results[0]!.nextDueAt;
    }
    let h = db.prepare("SELECT is_healthy, consecutive_failures FROM source_health WHERE source_id=?").get(src.id) as any;
    expect(h.is_healthy).toBe(0);
    expect(h.consecutive_failures).toBe(5);
    // 一次成功 → 复原
    const ok = await runFetchTick(db, { fetcher: fetcher as never, now: next });
    expect(ok.failures).toBe(0);
    h = db.prepare("SELECT is_healthy, consecutive_failures FROM source_health WHERE source_id=?").get(src.id) as any;
    expect(h.is_healthy).toBe(1);
    expect(h.consecutive_failures).toBe(0);
  });

  it("单源间隔下限：FETCH_INTERVAL_MIN=1 时 next 仍 ≥ now+5min", async () => {
    process.env.FETCH_INTERVAL_MIN = "1";
    try {
      const src = await addSource("https://blog.example.com/rss");
      const { runFetchTick } = await import("../src/modules/pipeline/fetchStage");
      const r = await runFetchTick(db, { fetcher: fixtureFetcher({ [src.url]: rssFixture }), now: NOW });
      expect(new Date(r.results[0]!.nextDueAt).getTime() - new Date(NOW).getTime()).toBeGreaterThanOrEqual(5 * 60_000);
    } finally {
      delete process.env.FETCH_INTERVAL_MIN;
    }
  });

  it("暂停源不进 due 扫描", async () => {
    const src = await addSource("https://blog.example.com/rss", true);
    const { runFetchTick } = await import("../src/modules/pipeline/fetchStage");
    const r = await runFetchTick(db, { fetcher: fixtureFetcher({ [src.url]: rssFixture }), now: NOW });
    expect(r.inserted).toBe(0);
    expect(r.scanned).toBe(0);
  });
});

describe("全文增灌（epic-6 票 02，AD-8 经既有 FetcherPort）", () => {
  const longBody = "很长的全文内容。".repeat(100); // 清洗后 ≥500 字 → 不触发
  const rssMixed = `<?xml version="1.0"?>
<rss version="2.0"><channel><title>T</title>
<item><title>Short</title><link>https://page.example.com/short</link><pubDate>${FRESH}</pubDate><description>短短摘要</description></item>
<item><title>Long</title><link>https://page.example.com/long</link><pubDate>${FRESH}</pubDate><description>${longBody}</description></item>
</channel></rss>`;
  const articleHtml = `<html><body><nav>站点导航</nav><article>${"<p>全文段落内容，讲述这篇文章的完整论述与细节，比 feed 摘要长得多。</p>".repeat(40)}</article></body></html>`;

  it("短正文条目抓原文覆盖 body_text；长正文零文章请求（阈值触发）", async () => {
    const src = await addSource("https://feed.example.com/rss");
    let articleCalls = 0;
    const fetcher = {
      async fetch(url: string) {
        if (url.startsWith("https://page.example.com/")) {
          articleCalls++;
          return { status: 200, body: articleHtml };
        }
        return { status: 200, body: rssMixed };
      },
    };
    const { runFetchTick } = await import("../src/modules/pipeline/fetchStage");
    const r = await runFetchTick(db, { fetcher, now: NOW });
    expect(r.inserted).toBe(2);
    expect(articleCalls).toBe(1); // 只有短正文条目触发全文抓取
    const rows = db.prepare("SELECT url, body_text FROM raw_entries ORDER BY url").all() as { url: string; body_text: string }[];
    const short = rows.find((x) => x.url === "https://page.example.com/short")!;
    const long = rows.find((x) => x.url === "https://page.example.com/long")!;
    expect(short.body_text).toContain("全文段落内容");
    expect(short.body_text).not.toContain("站点导航");
    expect(long.body_text).toBe(longBody); // 原样保留，无文章请求
  });

  it("降级：文章页 HTTP 500 与 fetcher 抛错（robots）都保留 feed 正文，源健康不受影响", async () => {
    const src = await addSource("https://feed.example.com/rss");
    const rssTwoShort = `<?xml version="1.0"?>
<rss version="2.0"><channel><title>T</title>
<item><title>Short</title><link>https://page.example.com/short</link><pubDate>${FRESH}</pubDate><description>短短摘要</description></item>
<item><title>Blocked</title><link>https://page.example.com/robots-blocked</link><pubDate>${FRESH}</pubDate><description>也短摘要</description></item>
</channel></rss>`;
    const fetcher = {
      async fetch(url: string) {
        if (url === "https://page.example.com/short") return { status: 500, body: "" };
        if (url === "https://page.example.com/robots-blocked") throw new Error("robots.txt Disallow：被该主机规则禁止（AD-8 抓取纪律）");
        return { status: 200, body: rssTwoShort };
      },
    };
    const { runFetchTick } = await import("../src/modules/pipeline/fetchStage");
    const r = await runFetchTick(db, { fetcher, now: NOW });
    expect(r.inserted).toBe(2);
    expect(r.failures).toBe(0); // 文章页失败不计源健康度（FR-16 语义=feed 抓取）
    const h = db.prepare("SELECT consecutive_failures, is_healthy FROM source_health WHERE source_id=?").get(src.id) as any;
    expect(h.consecutive_failures).toBe(0);
    expect(h.is_healthy).toBe(1);
    const rows = db.prepare("SELECT url, body_text FROM raw_entries ORDER BY url").all() as { url: string; body_text: string }[];
    expect(rows.find((x) => x.url === "https://page.example.com/short")!.body_text).toBe("短短摘要");
    expect(rows.find((x) => x.url === "https://page.example.com/robots-blocked")!.body_text).toBe("也短摘要"); // 双双降级保留 feed 正文
  });
});
