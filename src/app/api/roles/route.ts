import { NextResponse } from "next/server";
import { openDb, defaultDbPath } from "@/shared/db/connection";
import { listRoles, saveRole } from "@/modules/roles/service";
import { generateChiefDraft } from "@/modules/roles/chief";
import { createOpenAILlm } from "@/shared/ports/llm/deepseek";
import { BudgetPaused, createMeteredLlm } from "@/shared/ports/metering";

export const dynamic = "force-dynamic";

function db() {
  return openDb(defaultDbPath());
}

export function GET() {
  const d = db();
  try {
    return NextResponse.json({ roles: listRoles(d) });
  } finally {
    d.close();
  }
}

/** 参谋长生草稿（FR-9）：无 key 明确失败（手动起草兜底，grill 决议）。不落库。 */
export async function PUT(req: Request) {
  const body = (await req.json()) as { name?: string; goal?: string };
  if (!body.name || !body.goal) {
    return NextResponse.json({ error: "名称与一句话诉求必填（FR-8 两字段极简创建）" }, { status: 400 });
  }
  const transport = createOpenAILlm();
  if (!transport) {
    return NextResponse.json(
      { error: "参谋长不可用：未配置 LLM_API_KEY。可改用「手动起草」或配置后重试。", code: "llm-not-configured" },
      { status: 503 },
    );
  }
  const d = db();
  try {
    const draft = await generateChiefDraft(createMeteredLlm(d, transport), {
      name: body.name,
      goal: body.goal,
      now: new Date().toISOString(),
    });
    return NextResponse.json({ draft });
  } catch (e) {
    if (e instanceof BudgetPaused) {
      return NextResponse.json({ error: e.message, code: "budget-paused" }, { status: 429 });
    }
    return NextResponse.json({ error: String(e), code: "generate-failed" }, { status: 502 });
  } finally {
    d.close();
  }
}

/** 保存即生效（FR-10）：带 id 为编辑更新，否则新建（热键自动分配）。 */
export async function POST(req: Request) {
  const b = (await req.json()) as Record<string, unknown>;
  const d = db();
  try {
    let thresholdNumber: number | null = null;
    if (b.score_threshold !== null && b.score_threshold !== undefined && b.score_threshold !== "") {
      thresholdNumber = Number(b.score_threshold);
      if (!Number.isInteger(thresholdNumber) || thresholdNumber < 2 || thresholdNumber > 5) {
        return NextResponse.json({ error: "score_threshold 越界：2~5 整数或空" }, { status: 400 });
      }
    }
    const id = saveRole(d, {
      id: typeof b.id === "string" ? b.id : undefined,
      name: String(b.name ?? ""),
      goal: String(b.goal ?? ""),
      inclusionRules: String(b.inclusion_rules ?? ""),
      noiseRules: String(b.noise_rules ?? ""),
      noiseKeywords: String(b.noise_keywords ?? ""),
      reportFormat: String(b.report_format ?? ""),
      quickActions: b.quick_actions,
      scoreThreshold: thresholdNumber,
      promptOverridden: Boolean(b.prompt_overridden),
      compiledSystemPrompt: typeof b.compiled_system_prompt === "string" ? b.compiled_system_prompt : undefined,
      now: new Date().toISOString(),
    });
    const row = d.prepare("SELECT hotkey FROM roles WHERE id = ?").get(id) as { hotkey: number | null };
    return NextResponse.json({ id, hotkey: row.hotkey }, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 400 });
  } finally {
    d.close();
  }
}
