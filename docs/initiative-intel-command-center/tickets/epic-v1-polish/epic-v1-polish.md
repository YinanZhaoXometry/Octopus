---
type: epic
title: "v1 微调：写者断言·全文抓取·备份策略"
parent: initiative-intel-command-center
covers: ["R6"]
after: ["epic-notify-and-hardening"]
refined: true
risk: low
---

# v1 微调：写者断言·全文抓取·备份策略

## Description

Phase 1 收官后的微调轮，三项互不依赖的收尾：

1. **AD-18② 表域写者断言**——spine AD-18 要求五断言进 CI，`tests/architecture.test.ts` 现只有 ①③④⑤（epic-1 时②「空转待业务表」）。Phase 1 业务表已全部就位，断言②（正则扫 INSERT/UPDATE/DELETE 按表比对 AD-5 归属）现在落真齿。
2. **readability 全文抓取**——epic-2 决议两次 Deferred：现清洗深度 = feed 自带正文剥 HTML（`src/modules/pipeline/feeds.ts:18`）。升级为 @mozilla/readability 全文抓取（spine Stack 已定档 0.6.0），FR-24 的 4000 字截断从截摘要变为截全文，评估输入质量直接受益。
3. **SQLite 备份策略**——spine Deferred：「部署 epic 决定；AGENTS.md Gotchas 待补充」，一直无人认领。定档备份周期/方式并落 Gotchas。

## Outcome

架构门全齿（后续一切改动被表域写者断言守住）；评估读的是全文而非摘要；数据库有备份纪律，数据主权承诺（PRD §7）落到底。

## Done when

- [x] AD-18② 表域写者断言进 CI：五断言全齿（fixture 违规负例红 + 存量全仓正例绿）。
- [x] 短正文条目（<500 字）经既有 FetcherPort 全文抓取，readability 提取覆盖 `body_text`；失败/robots 降级不计健康度；全文 RSS 源零重复抓。
- [x] `platform.backup` 每日自产、7 份轮换 + `just backup`；恢复方法进 AGENTS.md Gotchas。
- [x] 真网冒烟一轮 + `just spec` 全绿。（HN 一轮 30 条→17 全文、twitter robots 拦截野外验证；89 tests）

## Boundaries

- 不碰 v2 项（误聚合拆分、SSE、自适应抓取频率、多推送渠道——均被真实使用/key 门控或明确 v2）。
- Must not change：AD-5 表域写者归属本身；FR-24 输入边界语义（只升级输入来源，边界规则不动）。
- 停留记忆 localStorage → preferences 迁移**不进本轮**（单用户单浏览器价值低，owner 未选）。

## Notes

- scope 由代理按推荐项代选（owner 未答复选择提示）：①②③ 入选，④ 停留记忆迁移落选；owner 可随时推翻。
- refine 走 nz 工程链（2026-11-24）：grill Round 1 四问 owner 全按推荐落定——断言②归属表硬编码测试内 + 完整语义（append-only/jobs 双写者）；全文抓取 500 字阈值触发、FetcherPort 零扩展复用（robots/SSRF/UA/20s 全既有）；覆盖 body_text 不加列；备份=worker 每日 `platform.backup`（db.backup API）7 份轮换 + just backup。零新缝零新 env 零新术语。
- spec — `../../../../.scratch/phase-1-v1/epic-6-v1-polish/spec.md`（**refine 产物 2026-11-24**：三票 57a77a5/763bd8a/71a9c51 全 ✅，89 tests，main ff 合并）
