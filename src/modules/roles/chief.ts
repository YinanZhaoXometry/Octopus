import { ulid } from "ulidx";
import { z } from "zod";
import type { Db } from "../../shared/db/connection";
import type { LlmPort } from "../../shared/ports/llm";

/**
 * 参谋长生草稿（FR-9）：极简输入 → 规则三件套 + 快捷操作建议 + 粗筛词表的可编辑草稿。
 * 输出 Zod 强校验（拒形状漂移，AD-4 同款纪律）；校验/解析失败重试一次（FR-22 同款）。
 * 计量（AD-7）：每次调用插 usage_log（caller=meta）——失败的调用也记账。
 * 不落库：草稿只返回给白盒抽屉（FR-10 未保存不生效）。
 */

const ChiefDraftSchema = z.object({
  inclusion_rules: z.string().min(1),
  noise_rules: z.string().min(1),
  noise_keywords: z.array(z.string()).min(1),
  report_format: z.string().min(1),
  quick_actions: z.array(z.string()),
});
export type ChiefDraft = z.infer<typeof ChiefDraftSchema>;

function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = fenced ? fenced[1] : text;
  return JSON.parse(raw.trim());
}

const SYSTEM = `你是 octopus 的参谋长（Meta-Agent）。指挥官会给出一对字段：幕僚名称与一句话核心诉求。
你的任务：产出该幕僚的完整可编辑规范草稿，只输出 JSON，不要任何其他文字。JSON 形状：
{
  "inclusion_rules": "收录标准（关注信号），1~3 句",
  "noise_rules": "降噪红线（过滤规则），1~3 句",
  "noise_keywords": ["粗筛关键词", "至少 3 个"],
  "report_format": "汇报格式（批注模板），1~2 句",
  "quick_actions": ["快捷操作建议", "2~4 个"]
}
语言：中文。术语用词：收录标准/降噪红线/汇报格式（PRD 规则三件套）。`;

export async function generateChiefDraft(
  db: Db,
  llm: LlmPort & { model?: string },
  input: { name: string; goal: string; now: string },
): Promise<ChiefDraft> {
  let lastError = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await llm.chat({
      system: SYSTEM,
      user: `幕僚名称：${input.name}\n一句话核心诉求：${input.goal}`,
    });
    // AD-7：append-only 台账，失败调用也记账
    db.prepare(
      "INSERT INTO usage_log (id, caller, role_id, model, input_tokens, output_tokens, created_at) VALUES (?, 'meta', NULL, ?, ?, ?, ?)",
    ).run(ulid(), llm.model ?? "unknown", r.usage.inputTokens, r.usage.outputTokens, input.now);

    try {
      const parsed = ChiefDraftSchema.parse(extractJson(r.text));
      return parsed;
    } catch (e) {
      lastError = String(e).slice(0, 300);
    }
  }
  throw new Error(`参谋长生草稿失败（已重试一次）：${lastError}`);
}
