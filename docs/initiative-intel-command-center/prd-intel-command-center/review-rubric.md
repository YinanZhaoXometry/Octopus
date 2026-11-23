# PRD Quality Review — prd-intel-command-center

评审日期：2026-11-23。校准 stakes：单人自用产品（自用为主、留开源口子），快速通道产出；4 处以上 `[ASSUMPTION]` 为有意保留的待确认项，成功指标自报式符合单人产品 stakes。按此校准，不按投资人级标准苛求。

## Overall verdict

这是一份少见的"强Done-ness"PRD：26 条 FR 每条都带可测 Consequences（200ms 切换、10s 生成、连续 5 次失败阈值、幂等锁、原子提交），Vision 有真实产品立场（手动切换是立场不是取舍），成功指标带三条真正成立的 counter-metrics。风险集中在术语层与需求交互的缝隙上：`归档` 一词在 Glossary 与 FR-6 中指两个不同操作，Backfill 与每日预算护栏的交互行为未定义——两处都会在下游故事拆分时绊倒实现者，但均为一行修复。

## Decision-readiness — strong

决策以决策的形式呈现，不以"考量"的形式埋没。三处最硬的证据：

1. §5 将"时间潮汐"列为**永久非目标**（"任何版本不得复活"）——这是被真实否决过的设计留下的护栏，不是模板条目。
2. FR-14（Backfill 不推送）、FR-26（免打扰恢复后**不补推**，角标仍在）都是明确给出"放弃了什么"的取舍——补推的便利性被主动放弃。
3. v1 战线:战区:幕僚 = 1:1:1（§3 Glossary）是一个真实的 v1 简化决策，且 §9 OQ-6（阈值按战区差异化）诚实保留了将来打破它的口子。

§9 的 7 个 Open Questions 都是真开放问题（源清单、渠道、预算、部署形态、SM-1 基线校准、阈值差异化、灵感库形态），没有一处是"修辞性问题+下句自带答案"。未使用 `[NOTE FOR PM]`，但单人产品中 PM=用户，张力已由 Non-Goals/OQ/ASSUMPTION 三类标记覆盖，不算缺陷。

### Findings

（无本维度发现）

## Substance over theater — strong

- **无 persona theater**：唯一用户"指挥官"带真实上下文（后端工程师、在读研究生、新手父亲），JTBD 四条全部具体且可反推需求（15 分钟巡完 → FR-1~FR-5；30 分钟新建 → FR-8~FR-13；一句话纠偏 → FR-7/FR-13；主动找到我 → FR-25/FR-26）。
- **无 NFR theater**：所有非功能性陈述给了边界而非形容词——切换 <200ms、首屏 <1s、生成 ≤10s、正文截断 4000 字、连续失败 ≥5 次标记不健康、月预算 ¥50~200。
- **无 vision theater**：§1 的差异化表述（"这条新闻对求职的我值 5 分，对做父亲的我无关"）无法替换进任何其他信息类 PRD；且明确引用 brief addendum §A 作为市场调研出处，不复述。
- **无 innovation theater**：§0 明确声明战略层"不在本文件复述"，PRD 只做蓝图落实现。

### Findings

（无本维度发现）

## Strategic coherence — strong

论点清晰且贯穿：信息按人生战线组织 + 幕僚按战线并行评估 + 用户手动切换视角。功能排序服从论点而非"先易后难"：幕僚工厂（4.3）直接服务"30 分钟新建战线"的 JTBD-2，Backfill（4.4）直接服务"新战区第一天不空"（UJ-2 climax）。

成功指标验证论点而非活动量：SM-1（日均资讯时长 ≤30 分钟）、SM-2（≥3 战区进入日常节奏）测的是生活质量而非 DAU。Counter-metrics 是亮点——SM-C1（反囤积）、SM-C2（推送量反制阈值失真）、SM-C3（幕僚数量反制成本线性增长）每条都点名了它制衡的误读与对应 FR，这超出单人产品的一般水准。MVP 范围类型为 problem-solving，§6.1/§6.2 划界逻辑与之匹配。

### Findings

（无本维度发现）

## Done-ness clarity — strong

本 PRD 最强的维度。26 条 FR 全部采用"Consequences (testable)"结构，绝大多数达到工程师可直接验收的程度，例如：

- FR-1：按键后 200ms 内完成渲染；"代码中不存在基于时钟触发视角切换的路径（架构评审项）"——连负向验收都给了。
- FR-13：幂等锁（重复点击不排队）、原子提交（刷新页面不产生半成品评估）、范围公式（抓取时间 > now-24h，与是否已有评估无关）。
- FR-16：阈值数值化（连续 ≥5 次失败标记、成功一次即解除）。
- FR-23：粗筛命中"不产生 LLM 调用，无评估记录（或显式'已过滤'状态）"——把可选实现路径也写清了。

### Findings

- **medium** Backfill 与每日预算护栏的交互未定义（§4.4 FR-13 / §4.7 FR-23）——FR-12 只约束按钮在活跃状态可用，未说明预算超限时 Backfill 是否暂停/拒绝/排队。24h 全量重评恰是大 token 消耗动作，两者必然相遇。*Fix:* 在 FR-13 或 FR-23 加一行："Backfill 受每日预算护栏约束，超限时暂停并在次日恢复（或明确拒绝入口）"。
- **medium** FR-16 "在管理页**与巡查路径上**可见"——"巡查路径"未落到具体位置（UJ-1 edge case 只写了源管理页），按现文无法验收。*Fix:* 写死位置，如"指挥台顶栏常驻不健康源计数徽章"，或删掉"巡查路径"改为纯管理页可见。
- **low** FR-25 推送正文 "`action_note` **或** 情报标题"——二选一的规则未定义（何时用哪个），实现者需自行发明。*Fix:* 定一条规则，如"action_note 非空即用之，为空回退标题"。
- **low** FR-18 "保留正文主体"、FR-20 无错误合并的撤销路径（误合并无法拆开）——单人产品可接受，但"正文主体"建议给出一个可判例（如"剥离脚本/样式/导航/广告后余文"）。

## Scope honesty — strong

§5 Non-Goals 九条全部显式，其中一条永久非目标、四条标注 v2 去向；§6.2 六条 out-of-scope 每条带原因或依赖（"依赖转接服务选型"）。无静默降级：灵感库 v1 砍成收藏列表被同时写进 §6.2 和 §9 OQ-7；评分阈值全局统一被写进 §6.2 并指向 OQ-6。

开放项密度：11 条 `[ASSUMPTION]` + 7 条 Open Questions / 26 条 FR——按单人快速通道校准，密度合理且全部显式标记，不构成 green-light 阻塞。

### Findings

（无本维度发现）

## Downstream usability — strong→adequate

§0 声明双下游（bmad-ux / bmad-architecture）。ID 体系健康：FR-1~26 连续无断号，UJ-1~3、SM-1~4 + SM-C1~3 齐全；FR→UJ、SM→FR 区间、FR→§10 的交叉引用全部可解析；UJ-2 climax "[5] 独立开发 (7)" 与 FR-4 热键分配规则内部自洽。每个 FR 脱离上下文可独立成故事来源。

术语层是唯一拖累项：Glossary 存在一词二义与漏收（见下），而 §0 明确声称"全文无同义词"——声称与现实有一处直接冲突。

### Findings

- **medium** `归档` 一词二义（§3 Glossary vs FR-6）——Glossary 定义"归档 = 幕僚 is_active=false"，FR-6 用"归档（移出高优流）"指卡片操作。两个数据模型操作（agent 停用 vs 情报移出流）共用同名动词，下游拆故事必然混淆。*Fix:* 卡片操作改名（如"沉底/移除/dismiss"），Glossary 只保留幕僚含义；或将卡片操作收进 Glossary 独立词条。
- **low** `灵感库`、`已读/未读` 未入 Glossary——灵感库出现在 FR-6、§6.2、§7 三处且 v1 形态已被砍窄；"角标 = 高优**未读**计数"依赖一个未定义的已读模型（FR-3 的 Consequences 实际上给出了战区级清零语义，建议把它提升进 Glossary）。*Fix:* 补两条词条。
- **low** "JTBD-4"（§4.8）被引用但 §2.1 的 JTBD 未编号——引用靠数第几条 bullet 才能解析。*Fix:* §2.1 加 JTBD-1~4 编号。

## Shape fit — strong

单人单操作者工具，rubric 允许 capability-spec 形态、UJs 可视为开销。本 PRD 的选择刚好相反且成立：只写 3 条 UJ，每条有具名主角（指挥官本人+语境），§2.3 明确声明"三条旅程按中等权重书写——它们将直接喂给 bmad-ux"——UJs 是承重结构而非装饰，密度恰当（不过度形式化）。无面向多干系人的章节冗余。作为 chain-top（喂 UX→架构），FR 的可测 Consequences 正是下游最需要的形态。

### Findings

（无本维度发现）

## Mechanical notes

- **Assumptions Index roundtrip**（3 处小漂移）：
  1. §10 "参谋长生成长度上限 10 秒"（对应 FR-9）——FR-9 Consequences 写了"10 秒内返回"但内联无 `[ASSUMPTION]` 标签；另 §2.3 UJ-2 写"数秒内"，与"10 秒"口径略有出入（数字一致性问题，非标签问题）。
  2. §10 "FR-26 免打扰默认 23:00–08:00" 挂在 FR-25 条目下——FR-26 内联无标签。
  3. §10 "部署形态单机 Docker" 标注出处为 §7，但 §7 全文未提 Docker；实际文本在 §9 OQ-4。索引出处指错节。
- **ID continuity**：FR-1~26、UJ-1~3、SM-1~4/SM-C1~3 全部连续唯一，无重复、无断号、无未解析引用。
- **Glossary drift**：除上述 `归档` 二义与 `灵感库`/`已读` 漏收外，其余术语（战区/战线/幕僚/白盒抽屉/粗筛/高优情报/角标）全文使用一致，Glossary 中"v1 中战线:战区:幕僚 = 1:1:1"有效中和了战线/战区的口语混用。
- **Cross-file refs**：§0 引用的 `brief-intel-command-center.md` 与 `addendum.md` 均存在，相对路径正确。
- **必选项覆盖**（按 stakes）：Vision/Target User/Glossary/Features/Non-Goals/MVP Scope/Constraints/Success Metrics/Open Questions/Assumptions Index 齐全；无独立 Acceptance 章节由 FR 级 Consequences 承担，形态合适。
