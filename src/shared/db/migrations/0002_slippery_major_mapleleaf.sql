-- 种子源（grill 决议 2026-11-24：仅 HN 官方 RSS；其余源指挥官管理页自加，A1）。
INSERT OR IGNORE INTO sources (id, kind, title, url, is_paused, created_at)
VALUES ('01JDSEEDHNFROntlN000000000', 'hackernews', 'Hacker News', 'https://news.ycombinator.com/rss', 0, '2026-11-24T00:00:00.000Z');

--> statement-breakpoint

INSERT OR IGNORE INTO source_health (source_id, next_fetch_at, is_healthy, consecutive_failures)
VALUES ('01JDSEEDHNFROntlN000000000', '1970-01-01T00:00:00.000Z', 1, 0);
