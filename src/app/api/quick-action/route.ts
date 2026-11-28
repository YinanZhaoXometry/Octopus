import { NextResponse } from "next/server";
import { openDb, defaultDbPath } from "@/shared/db/connection";
import { createOpenAILlm } from "@/shared/ports/llm/deepseek";
import { BudgetPaused, createMeteredLlm } from "@/shared/ports/metering";
import { runQuickAction, listQuickActionResults } from "@/modules/roles/quickActions";

export const dynamic = "force-dynamic";

/** 快捷操作执行（epic-14，FR-6 v2）：结果表即缓存（POST 复用零成本）；GET 取已有。 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const roleId = url.searchParams.get("roleId");
  const itemId = url.searchParams.get("itemId");
  if (!roleId || !itemId) return NextResponse.json({ error: "roleId/itemId 必填" }, { status: 400 });
  const d = openDb(defaultDbPath());
  try {
    return NextResponse.json({ results: listQuickActionResults(d, roleId, itemId) });
  } finally {
    d.close();
  }
}

export async function POST(req: Request) {
  const b = (await req.json()) as { itemId?: string; roleId?: string; action?: string };
  if (!b.itemId || !b.roleId || !b.action) {
    return NextResponse.json({ error: "itemId/roleId/action 必填" }, { status: 400 });
  }
  const transport = createOpenAILlm();
  if (!transport) {
    return NextResponse.json(
      { error: "快捷操作需要 LLM_API_KEY。配置后重试。", code: "llm-not-configured" },
      { status: 503 },
    );
  }
  const d = openDb(defaultDbPath());
  try {
    const r = await runQuickAction(d, {
      llm: createMeteredLlm(d, transport),
      roleId: b.roleId,
      itemId: b.itemId,
      action: b.action,
      now: new Date().toISOString(),
    });
    return NextResponse.json(r);
  } catch (e) {
    if (e instanceof BudgetPaused) {
      return NextResponse.json({ error: e.message, code: "budget-paused" }, { status: 429 });
    }
    return NextResponse.json({ error: String(e), code: "quick-action-failed" }, { status: 502 });
  } finally {
    d.close();
  }
}
