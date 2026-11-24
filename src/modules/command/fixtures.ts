import type { DeckCard } from "./flow";

/**
 * epic-4 前半 fixtures（spec 定夺）：两套战区卡片覆盖四区段。
 * Wave 2「接真数据」只替换数据源——本文件删除，卡片流消费 /api 真评估。
 */

const now = "2026-01-03T08:00:00Z";

const setA: DeckCard[] = [
  { id: "a-1", score: 5, title: "DeepSeek 发布新 coder 模型，价格再降", actionNote: "评估管线成本假设需复核", sources: [{ label: "Hacker News", url: "https://news.ycombinator.com/item?id=1" }], publishedAt: "2026-01-03T06:30:00Z" },
  { id: "a-2", score: 4, title: "Next.js 16.5 发布：cache components 稳定", actionNote: "升级窗口评估，关注 breaking changes", sources: [{ label: "官方博客", url: "https://nextjs.org/blog" }, { label: "HN", url: "https://news.ycombinator.com/item?id=2" }], publishedAt: "2026-01-03T05:00:00Z" },
  { id: "a-3", score: 4, title: "pnpm 11 发布，默认隔离构建", actionNote: "升级影响面小，下个迭代跟进", sources: [{ label: "GitHub", url: "https://github.com/pnpm/pnpm/releases" }], publishedAt: "2026-01-02T22:00:00Z" },
  { id: "a-4", score: 3, title: "SQLite 3.56 合入 WAL2 分支", actionNote: "关注但对当前栈无动作", sources: [{ label: "SQLite", url: "https://sqlite.org/changes" }], publishedAt: "2026-01-02T12:00:00Z" },
  { id: "a-5", score: 2, title: "某厂商发布 AI 键盘", actionNote: "与诉求无关", sources: [{ label: "RSS", url: "https://blog.example.com/kb" }], publishedAt: "2026-01-02T09:00:00Z" },
  { id: "a-6", score: 4, title: "评估失败的卡片（fixture）", actionNote: "", sources: [{ label: "RSS", url: "https://blog.example.com/x" }], publishedAt: "2026-01-03T07:00:00Z", failed: true },
];

const setB: DeckCard[] = [
  { id: "b-1", score: 5, title: "智谱 embedding-3 价格调整，2048 维不变", actionNote: "成本模型重算：日预算余量扩大", sources: [{ label: "官方公告", url: "https://open.bigmodel.cn" }], publishedAt: "2026-01-03T07:10:00Z" },
  { id: "b-2", score: 4, title: "Drizzle 0.46 支持 SQLite vec0 元数据列", actionNote: "聚合查询可简化，记入 backlog", sources: [{ label: "GitHub", url: "https://github.com/drizzle-team/drizzle-orm" }], publishedAt: "2026-01-03T02:00:00Z" },
  { id: "b-3", score: 3, title: "RSS 解析器生态近况", actionNote: "仅知识储备", sources: [{ label: "RSS", url: "https://blog.example.com/rss-eco" }], publishedAt: "2026-01-01T18:00:00Z" },
  { id: "b-4", score: 1, title: "招聘广告：不相关岗位", actionNote: "命中降噪红线", sources: [{ label: "RSS", url: "https://jobs.example.com/1" }], publishedAt: "2026-01-02T08:00:00Z" },
  { id: "b-5", score: 4, title: "评估失败的卡片（fixture）", actionNote: "", sources: [{ label: "RSS", url: "https://blog.example.com/y" }], publishedAt: "2026-01-03T07:30:00Z", failed: true },
];

/** 按战区给固定 fixture 集（第 3+ 个战区轮转复用 A 集）。 */
export function fixturesForTheater(theaterIndex: number): DeckCard[] {
  return theaterIndex % 2 === 0 ? setA : setB;
}

export const FIXTURES_UPDATED_AT = now;
