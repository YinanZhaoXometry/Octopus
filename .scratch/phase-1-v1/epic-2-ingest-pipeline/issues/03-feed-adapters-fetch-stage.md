# 03: feed 适配器 + fetch.tick stage

**What to build:** RSS/HN/arXiv 三个 feed 适配器（都走 fetcher 端口 + rss-parser）；fetch.tick stage：扫到期源 → 逐源抓取 → 清洗（剥 HTML）→ url_hash 去重 → 旧档准入（AD-17，>48h 双标记）→ source_health 健康度与退避。调度接入 worker tick（每分钟自产 fetch.tick）。

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] fixture feed → raw_entries 落库；同 URL 二次出现仍一行（url_hash 去重）
- [ ] >48h 条目 raw_entry+item 双 archived_on_arrival；无发布时间按新处理
- [ ] 健康度：连续 5 败→不健康；1 成→复原清零；退避 30→60→120…封顶 720；单源下限 5 分钟不被戳穿
- [ ] 暂停源不进 due 扫描；FETCH_INTERVAL_MIN 缺省 30
- [ ] 三 kind 适配器同契约（fixture 各一例）；`just spec` 绿
