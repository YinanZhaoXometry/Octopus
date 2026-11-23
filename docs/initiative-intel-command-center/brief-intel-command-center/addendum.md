# Addendum：个人情报指挥中心（Blueprint v1.2）

> 本文件保存属于下游文档（PRD / 架构设计）的深度材料与简报装不下的决策背景。开放问题的唯一汇总处是 §D。

## A. 竞品调研全文（2026-11-23，调研子代理产出）

### 主流产品的 AI 做法

- **Feedly**：AI Feeds（实体/关键词/**自然语言过滤器**，2025 年 4-8 月上线）+ Leo 引擎对文章排序，支持 prioritize/mute（"Less Like This"）降噪。AI Feeds 可在同一批源上建多条不同规则的 Feed，**形似"多视角"，但无"多角色对同一流分别打分"的产品化功能**。
  - 来源：feedly.com/ai；docs.feedly.com/article/812；feedly.com/new-features/posts/fine-tune-your-feedly-ai-feeds-with-natural-language-filters
- **Inoreader**：2025 年 3 月推出 Intelligence——文章摘要、预定义/自定义 prompt、问答、报告，可选 ChatGPT/Claude/Gemini。自定义 prompt 作用于单篇文章，非对整条流的持续 persona 规则。
  - 来源：inoreader.com/blog/2025/03/inoreader-intelligence-and-article-summaries-are-here.html；inoreader.com/features/intelligence
- **Readwise Reader**：Ghostreader 做 AI 摘要/术语解释/对选中文本执行 AI 动作，推理费含在订阅内。来源：docs.readwise.io/reader/docs/faqs/ghostreader
- **Folo（Follow，开源 RSSNext/Folo）**：AI 摘要、翻译、TTS，Plus 档支持自带 API key 与模型选择。来源：folo.is/pricing
- **Particle News**（2024-2025 兴起，前 Twitter 产品负责人创办）：AI 摘要 + **"Opposite Sides" 多视角**（固定的左右翼多视角，对比左右翼媒体对同一故事的框架）+ 故事问答；已与 AP/路透/AFP/Time/Fortune 签内容授权，App 免费。视角是固定维度，非用户自定义角色。
- 其他：Artifact 已关停、技术被 Yahoo 收购复活为 Yahoo News；继任者 Bulletin（AI 摘要+标题党重写）；Sentinel（AI 新闻编辑室）；Otherweb（偏见过滤）；RSSFlow 是少数做"每篇文章 AI 打分+标签+按最低分过滤"的产品，但为单维分数，非多角色。来源：rssflow.oinchain.com/help/filters

### 自定义 AI 角色/提示词过滤信息流

- 未查到任何主流产品支持"用户定义多个 AI 角色/agent 规则对同一信息流并行评分"。此功能目前基本空白。

### 定价（消费级区间约 $6-13/月）

- Feedly：Free / Pro ~$6/月 / Pro+ ~$12/月（AI 需 Pro+）；企业版 $1,600+/月
- Inoreader：Free（150 源）/ Pro $7.50/月（年付）含 100 万 Intelligence tokens
- Readwise：$9.99/月（年付）-12.99/月，无免费层
- Folo：免费（每日 3 次 AI 摘要）/ Basic $4.17/月 / Plus $8.33/月 / Pro $83.33/月（年付折算）
- Particle：免费（靠授权合作与融资）

### 市场空白与风险评估

- 未查到"个人多战线（求职/学业/家庭/副业）情报指挥台"定位的成熟商业产品。最接近的只有零散开源项目（Claude Code 求职指挥台技能、"个人情报简报"自建项目）和 RiseIQ Helios（仅覆盖职业单线）、Notion AI（通用工作台，非信息情报流）。
- **风险**：Feedly/Inoreader 的自然语言过滤功能可快速跟进"类角色"玩法，需靠"战线-行动"闭环建立壁垒。

## B. v1.1 → v1.2 迭代决策记录（简报之外的重要背景）

1. **被否决的设计："时间潮汐"自动切换。** v1.1 曾设想基于时间自动轮换战区视角；用户明确否决：**自动化只允许存在于后台情报搜集与清洗，什么时候切换视角、关注哪个战区，完全由用户亲自掌控。** 替代方案 = 高优未读角标（`score >= 4` 计数）。
2. **架构演进：固定 4 角色 → 动态 roles 配置表。** 原评估流水线硬编码四个角色（求职雷达/学术毕业/父亲/AI 前沿），v1.2 改为 `SELECT * FROM roles WHERE is_active = true` 动态加载。
3. **幕僚生成的产品哲学：白盒而非黑盒。** AI 生成的配置不直接黑盒生效，必须先经用户编辑确认——这是产品立场而非功能细节。

## C. 数据架构要点（供 PRD / 架构文档展开）

### roles 表的单条动态角色配置示例

```json
{
  "role_id": "role_indie_hacker",
  "name": "独立开发",
  "hotkey": "5",
  "is_active": true,
  "rules": {
    "focus": "海外SaaS案例、真实用户痛点、微型工具变现复盘",
    "ignore": "卖课广告、纯融资新闻、无具体细节的宏观分析",
    "report_format": "【痛点场景】+【变现模式】+【技术栈评估】，限 40 字内"
  },
  "compiled_system_prompt": "你是一名敏锐的独立开发商业参谋...",
  "quick_actions": ["存入灵感库", "查看竞品链接"]
}
```

`compiled_system_prompt` 由 AI 自动生成，且允许用户在前端文本框直接覆盖修改。幕僚规范统一为四类字段：**收录标准（关注信号）、降噪红线（过滤规则）、汇报格式（批注模板）、快捷操作**；三步闭环（极简输入 → 参谋长生成 → 白盒微调）的产品体验在简报 The Solution 一节已述。

### 后台采集流水线工作流（v1.2）

1. 爬虫/RSS 抓取到新文章后，先查询 `SELECT * FROM roles WHERE is_active = true` 获取当前启用的所有幕僚配置。
2. 动态组装成一个多维评估请求发给大模型，返回各 `role_id` 对应的 `score` 和 `action_note` 存入 `items.evaluations`。
3. 角色归档即 `is_active = false`，历史数据保留（UI 效果见简报）。

### 白盒微调面板的四维配置（以"独立开发"为例）

| 配置维度 | AI 自动生成示例 | 日常微调方式 |
| --- | --- | --- |
| 关注信号（收录标准） | 海外独立开发者月入过万复盘、Reddit/HN 用户痛点吐槽、开源替代品需求 | 随时增删关键词，如追加"优先关注 B2B 工具类" |
| 降噪红线（过滤规则） | 剔除"零基础月入十万"营销号、无具体产品形态的纯鸡汤文 | 发现漏网之鱼时加一条"过滤掉区块链/Web3 相关" |
| 汇报格式（批注模板） | 【痛点场景】+【变现模式】+【技术栈评估】（限 40 字内） | 调整最关心的字段 |
| 底层 System Prompt | 根据上述三项自动拼接生成的完整大模型指令 | "高级模式"直接手改完整 Prompt |

## D. 待用户确认的开放问题（唯一汇总处）

- 信息源清单（首版接入哪些：HN/Reddit、RSS 博客、arXiv、中文生态公众号/知乎/X？）
- 推送渠道首选（Web Push / Telegram Bot / Bark / 邮件摘要）
- LLM 评估预算上限与模型选型（便宜模型 + 粗筛前置的取舍）
- 部署形态（本地 Docker / 家用服务器 / 云主机）
- 成功标准中的基线数字校准（当前资讯时长、"漏情报"焦虑的主观刻度）

> **PRD 关闭记录（2026-11-23）**：中文生态源 → PRD §5/§6.2 列为 v2 排除；推送渠道 → 假设 Web Push（PRD FR-25）；LLM 预算 → 假设 ¥50~200/月（PRD FR-23）；部署形态 → 假设单机 Docker（PRD §9 OQ-4）；基线校准 → PRD §9 OQ-5。以上为本清单的最终归宿，本节保持简报阶段的原始记录。
