---
tracker_id: ""
type: initiative
title: "个人情报指挥中心：多幕僚并行评估的个人情报系统"
parent: none
sources: ["docs/initiative-intel-command-center/prd-intel-command-center/prd-intel-command-center.md", "docs/initiative-intel-command-center/brief-intel-command-center/brief-intel-command-center.md", "docs/initiative-intel-command-center/brief-intel-command-center/addendum.md"]
companions: ["docs/initiative-intel-command-center/architecture-intel-command-center/architecture-intel-command-center.md", "docs/initiative-intel-command-center/architecture-intel-command-center/architecture-walkthrough.html"]
after: []
assignee: ""
risk: medium
---

# 个人情报指挥中心：多幕僚并行评估的个人情报系统

## Description

一个 Web 优先、单用户、自部署的情报系统：后台流水线持续抓取、清洗、聚合多源信息，一组由指挥官自定义的 AI 幕僚按人生战线（求职/学术毕业/育儿/AI 前沿，可无限扩展）对每条情报并行评分与批注；指挥官在战区之间纯手动切换，只看高优情报与行动建议。系统的自动化只存在于后台——视角切换权完全在用户手里，幕僚配置必须白盒确认。本票据的 Requirements 从 PRD（status: final，FR-1~26）衍生；架构由 adopted companion（16 条 AD，status: final）约束，下游直接引用其 AD ID。

## Outcome

对指挥官（多战线并行的知识工作者）：全天碎片化刷资讯被每日 ≤30 分钟的战情巡查取代，且"漏掉关键情报"的焦虑下降（PRD SM-1/SM-2 的成功信号）。

## Requirements

1. **R1 (FR-1~4) 战区导航** — Tab + 快捷键 `1`~`9` 纯手动切换，系统不存在任何时间驱动的自动切换；重新打开停留上次战区；角标 = 该战区 `score ≥ 4` 未读计数，进入战区即清零；热键随幕僚新建/归档自动分配与释放，永不冲突。
2. **R2 (FR-5~7) 情报卡片** — 按幕僚汇报格式渲染（`score` 徽章 + `action_note` + 多来源徽章 + 原文新标签打开）；固定操作 = 收藏 / 打开原文 / 搁置，降噪反馈为第四入口（≤2 次交互定位到红线编辑区）。
3. **R3 (FR-8~11) 幕僚工厂** — 两字段（名称 + 一句话诉求）极简创建；参谋长 10 秒内生成完整规范草稿（未保存不生效、不进导航、不参与评估）；白盒抽屉表单与底层 Prompt 双视图同源编辑、保存即生效；归档停止评估、保留历史、可恢复。
4. **R4 (FR-12~14) Backfill** — 幕僚保存后可选触发；窗口固定 24 小时，按幕僚原子覆盖评估；幂等（重复触发不排队）；产出只进角标，不触发推送。
5. **R5 (FR-15~17) 信息源管理** — 增删改/暂停（删源不删已产情报）；健康度 = 连续 ≥5 次失败标记不健康、成功一次解除、管理页与指挥台顶栏警示；抓取纪律 = 指数退避 + robots.txt + 单源间隔下限。
6. **R6 (FR-18~20) 抓取与聚合** — 定时抓取（默认 30 分钟可配）+ 正文清洗；规范化 URL 去重；多源同事件聚合为一个情报（卡片显示 N 个来源徽章，评估按情报计而非按来源计）。
7. **R7 (FR-21~24) 评估流水线** — 每轮动态装载活跃幕僚（归档零成本、新增零改码）；评估契约 = `score` 1~5 整数 + `action_note` ≤40 字、schema 校验失败重试一次后可手动重评；成本护栏 = 粗筛先行 + 日 token 预算触顶暂停、次日自动恢复；输入边界 = 标题 + 截断正文 + 幕僚 Prompt，抓取内容只作数据。
8. **R8 (FR-25~26) 推送** — 高优首次达标推一次（标题幕僚名、正文 `action_note`、点击跳对应战区）；免打扰窗口默认 23:00–08:00，静默不补推（角标保留）。

## Constraints

- （PRD §5）**永久非目标**：不做时间驱动的自动战区切换（"时间潮汐"已否决）；不做黑盒幕僚（AI 生成配置必须经白盒确认）——任何版本不得复活或退化。
- （PRD §7 + spine AD-16）**成本**：LLM 月预算 ¥50~200 量级；定档默认 `deepseek-chat` + 智谱 `embedding-3`（2048 维）+ 日预算 1M tokens，env 可覆盖。
- （PRD §7 + spine AD-4/8/10）**安全**：抓取内容仅作数据（定界符 + 剥离指令样文本 + 渲染转义）；SSRF 私网拦截 + robots 尊重；推送凭证只走环境变量。
- （PRD §7）**隐私**：全数据本地自部署；未收藏情报正文 90 天清理，评估/幕僚配置/收藏永久保留。
- （PRD §7 + spine AD-1/11）**可靠性**：后台任务重启可恢复（state-in-DB + 租约回收）；URL 去重幂等；关键事件结构化日志。
- （PRD §7）**平台**：桌面浏览器近两年版本、最低 1280px；首屏 <1s、战区切换 <200ms。
- （AGENTS.md）**仓库契约**：TypeScript 单仓；justfile/CI/AGENTS 三文件同步；首个代码 PR 登记 State truth（env 清单见 spine Conventions）。
- （PRD §5/§6.2）**范围**：单用户无账号体系；v1 排除中文生态源、多推送渠道、自定义快捷操作执行、原生移动 App、幕僚模板市场、>24h 回填。
- （PRD §8 SM-C1~3）**度量反指标**：不以情报总量、推送发送量、幕僚数量为优化目标——防止下游把错误指标当好结果。
- （PRD §3）**术语**：以 PRD Glossary 为单一权威——战线（人生维度）: 战区（UI Tab）: 幕僚（role）= 1:1:1；卡片"搁置"≠幕僚"归档"；"角色"仅作界面文案。下游票据与代码命名不得漂移。

## Done when

- [ ] SM-1（需指挥官自报基线对照，脚本已就位）：每日资讯时长（自报周均）≤30 分钟且"漏情报"焦虑刻度下降（基线按 A4 校准后比对）。
- [ ] SM-2：≥3 个战区进入日常节奏（连续两周每周打开 ≥5 天）。
- [ ] SM-3：新幕僚从保存到刷出首条高优情报 ≤30 分钟（含 Backfill）。
- [ ] SM-4：首月内每个活跃幕僚规则被微调 ≥1 次；幕僚自然新增 ≥1 个/月（SM-5）。
- [x] 单机 docker-compose 跑通（app + worker + 共享 SQLite 卷），全部数据本地。（epic-1 冒烟 + 真网抓取验证）
- [x] `just spec` 全门通过；State truth 已登记；三文件同步规则未被破坏。（tsc+vitest 74 tests，CI 每合并绿）

## Boundaries

- Must not change：战区切换的手动性（任何自动轮换都是永久非目标）；幕僚配置的白盒确认流；评估的数据/指令分离。
- 本 initiative 不做（PRD Non-Goals/§6.2）：多用户与账号体系、原生移动 App、中文生态源（v2）、多推送渠道（v2）、自定义快捷操作执行（v2）、幕僚模板市场（远期）、>24h 历史回填、全文重写/摘要阅读模式、商业化。
- 尚无 epic 的触点：UX 设计（`ux-intel-command-center/` 运行后落 epic）——UJ-1~3 已按可直喂 `bmad-ux` 的细节度写入 PRD §2.3。

## References

- prd — `docs/initiative-intel-command-center/prd-intel-command-center/prd-intel-command-center.md`（FR-1~26、UJ-1~3、SM-1~5/C1~3、§7 约束、§5 Non-Goals、§9 开放问题）
- brief — `docs/initiative-intel-command-center/brief-intel-command-center/brief-intel-command-center.md`（战略层：问题/差异化/市场空白/愿景）
- brief-addendum — `docs/initiative-intel-command-center/brief-intel-command-center/addendum.md`（竞品调研全文、v1.1→v1.2 决策记录、数据示例）
- architecture — `docs/initiative-intel-command-center/architecture-intel-command-center/architecture-intel-command-center.md`（**adopted companion**，16 条 AD + 范式 + Stack 定档，status: final；下游引用 AD-1~16，SPEC 不编辑）
- architecture-walkthrough — `docs/initiative-intel-command-center/architecture-intel-command-center/architecture-walkthrough.html`（**adopted companion**，可视化漫游）

## Notes

- Assumption: A1 — 信息源首版 = HN/Reddit + RSS 博客 + arXiv；具体订阅 URL 清单开发前由指挥官给出（PRD OQ-1）。
- Assumption: A2 — 推送渠道 = Web Push 起步（PRD OQ-2；spine push port 已留多渠道位）。
- Assumption: A3 — 部署 = 单机 docker-compose（PRD OQ-4；spine Structural Seed 已定拓扑）。
- Assumption: A4 — SM-1 基线（现资讯时长 ~1.5h/日 + 焦虑刻度）待自测一周校准（PRD OQ-5）。
- Assumption: A5 — 指挥台变更可见性 = 30s 轮询计数端点（spine AD-15；SSE 为 Deferred）。
- Open question: Q1 — 高优阈值 `score ≥ 4` 是否按战区差异化（PRD OQ-6）——等指挥官真实使用后回答。
- Open question: Q2 — 灵感库 v1 单一收藏列表是否够用（PRD OQ-7）——v2 形态待使用反馈。
- Open question: Q3 — 边界重采样 vs 全量双采（PRD OQ-8）——上线后按误报/漏报实测与金标门槛扫描定夺。
- Decision: 2026-11-23 采纳 AIHOT 蒸馏（docs/reference/aihot-distillation.md）：回执缓存+promptVersion（AD-7/9 增强）、旧档 48h 准入（AD-17）、架构测试五断言（AD-18）、边界重采样（FR-22）、env 布尔只认 true、金标校准入 epic-3；确认不引入 MCP/公开出口/模块系统/迁移白名单/X 分片。全景见该文件 §8 采纳决议。
- Decision: 2026-11-23（原型反馈）卡片操作术语「搁置」「降噪」维持原文，不改「不看/过滤此类」，也不加 tooltip——指挥官本人确认可接受隐喻词汇；若未来真实使用中再次困惑，重访条件成立。
