# 01: TRUSTED_FETCH_HOSTS 信任名单 + RSSHub compose 服务

**What to build:** 一条命令 `just up-cn` 起自托管 RSSHub（profile cn，宿主 1200），源管理页加 `http://localhost:1200/<route>` 即入既有流水线；fetcher 适配器读 `TRUSTED_FETCH_HOSTS`（精确 host:port 匹配）豁免私网判定——SSRF 其余纪律（robots/UA/超时/scheme）照旧，名单外 fail-closed。

**Blocked by:** None

**Status:** done 2026-11-25

- [x] 信任名单命中（127.0.0.1 精确端口）→ fetch 成功（fixture server）
- [x] 未列私网/环回 → 照旧连接前拒绝（零请求证明）；精确匹配：列 :1200 时 :1201 仍拒
- [x] robots 对信任 host 照常生效（Disallow 降级不抓）
- [x] `TRUSTED_FETCH_HOSTS` 进 .env.example（④闭环绿）+ AGENTS.md State truth 行
- [x] compose `rsshub` 服务（profiles:["cn"]、1200:1200）+ `just up-cn` recipe；默认 `just up` 零变化
- [x] AGENTS.md Gotchas：RSSHub 加源示例（含智谱 429 现状关联提示）；`just spec` 全绿
