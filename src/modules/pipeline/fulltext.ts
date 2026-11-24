import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";
import type { Db } from "../../shared/db/connection";
import type { FetcherPort } from "../../shared/ports/fetcher";

/**
 * 全文增灌（epic-6 票 02，闭合 epic-2 两度 Deferred）：feed 自带正文过短的条目，
 * 经既有 FetcherPort 抓原文页（AD-8 robots/SSRF/UA/超时纪律照走），readability 提取正文
 * 覆盖 raw_entries.body_text——评估（FR-24 4000 字截断）从此读全文而非 feed 摘要。
 * 失败降级保留 feed 正文、只记结构化日志、不计源健康度（FR-16 语义=feed 抓取，不动）。
 * 提取搭配照 AIHOT content/extract.ts 先例：@mozilla/readability + linkedom。
 */

export const FULLTEXT_MIN_BODY_CHARS = 500; // 清洗后正文低于此值才抓原文（全文 RSS 源零重复抓）
export const FULLTEXT_MAX_CHARS = 20_000; // 提取结果上限，防巨页灌库（评估侧只读前 4000）
const FULLTEXT_CONCURRENCY = 4;

export function extractArticleText(html: string): string | null {
  try {
    const { document } = parseHTML(html);
    const text = new Readability(document).parse()?.textContent?.replace(/\s+/g, " ").trim() ?? "";
    if (!text) return null;
    return text.slice(0, FULLTEXT_MAX_CHARS);
  } catch {
    return null; // 解析炸 = 降级，同失败路径
  }
}

export interface PendingFulltext {
  id: string;
  url: string;
}

/** 聚合前增灌：并发上限 4；条目级失败只记日志、保留 feed 正文。返回成功覆盖条数。 */
export async function enrichShortBodies(
  db: Db,
  pending: PendingFulltext[],
  fetcher: FetcherPort,
  now: string,
): Promise<number> {
  if (pending.length === 0) return 0;
  const update = db.prepare("UPDATE raw_entries SET body_text = ? WHERE id = ?");
  let enriched = 0;
  let cursor = 0;

  async function worker(): Promise<void> {
    while (cursor < pending.length) {
      const entry = pending[cursor++];
      try {
        const res = await fetcher.fetch(entry.url);
        if (res.status !== 200) {
          console.log(
            JSON.stringify({ ts: now, module: "pipeline", stage: "fetch.fulltext", itemId: entry.id, event: "skip", reason: `HTTP ${res.status}` }),
          );
          continue;
        }
        const text = extractArticleText(res.body);
        if (!text) {
          console.log(
            JSON.stringify({ ts: now, module: "pipeline", stage: "fetch.fulltext", itemId: entry.id, event: "skip", reason: "extract-empty" }),
          );
          continue;
        }
        update.run(text, entry.id);
        enriched += 1;
      } catch (e) {
        // robots Disallow / SSRF 拦截 / 网络失败都落这里：降级，不重抛（健康度语义不动）
        console.log(
          JSON.stringify({ ts: now, module: "pipeline", stage: "fetch.fulltext", itemId: entry.id, event: "skip", reason: String(e).slice(0, 200) }),
        );
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(FULLTEXT_CONCURRENCY, pending.length) }, worker));
  return enriched;
}
