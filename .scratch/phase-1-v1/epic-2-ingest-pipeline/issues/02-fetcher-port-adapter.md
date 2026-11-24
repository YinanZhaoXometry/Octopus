# 02: fetcher 端口适配器 — SSRF + robots + http

**What to build:** AD-8 的安全抓取面，全系统唯一的出站 HTTP：仅 http/https；域名解析后拦截私网/环回/链路本地；robots.txt 按主机缓存、Disallow 即跳过；返回 status+body。业务代码从此不得自建抓取通道。

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] 私网/环回/链路本地 URL 在连接前拒绝（测试证明没连上本地 http server）
- [ ] robots Disallow 的路径跳过（fixture robots）；robots 按主机缓存不重复拉取
- [ ] 正常 http 路径 200 + body 返回（本地 fixture server）
- [ ] 非白名单 scheme（ftp: 等）拒绝
- [ ] `just spec` 绿
