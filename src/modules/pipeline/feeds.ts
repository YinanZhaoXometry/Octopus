import Parser from "rss-parser";
import type { SourceKind } from "../../shared/db/schema";

/**
 * feed 适配器（epic-2）：三种 kind 目前同走 RSS/Atom 解析（HN/arXiv 官方 feed 均为 RSS 系）。
 * kind 保留为行为位：未来 HN API 抓取、arXiv API 分页在此分叉。
 */

const parser = new Parser();

export interface FeedEntry {
  url: string;
  title: string;
  publishedAt: string | null;
  body: string;
}

/** 剥 HTML 标签 + 解常用实体 + 压空白（清洗深度=feed 自带正文，全文抓取属 Deferred）。 */
export function stripHtml(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function parseFeed(kind: SourceKind, xml: string): Promise<FeedEntry[]> {
  const parsed = await parser.parseString(xml);
  return (parsed.items ?? [])
    .filter((it) => it.link)
    .map((it) => ({
      url: it.link!,
      title: stripHtml(it.title ?? it.link!),
      publishedAt: it.isoDate ?? it.pubDate ?? null,
      body: stripHtml(it.content ?? it.contentSnippet ?? ""),
    }));
}
