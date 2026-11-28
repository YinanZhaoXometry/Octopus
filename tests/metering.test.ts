import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Db } from "../src/shared/db/connection";
import type { EmbeddingTransport, LlmTransport } from "../src/shared/ports/transport";

// 缝 A + 假传输适配器：在 MeteredLlmPort / MeteredEmbeddingPort / isLlmBudgetPaused 公共接缝验证 AD-3/AD-7。
const NOW = "2026-01-03T10:00:00.000Z"; // Asia/Shanghai 2026-01-03 18:00
let dir: string;
let db: Db;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "octopus-meter-"));
  const { openDb } = await import("../src/shared/db/connection");
  const { runMigrations } = await import("../src/shared/db/migrate");
  db = openDb(join(dir, "meter.db"));
  runMigrations(db);
});

afterEach(() => {
  delete process.env.LLM_DAILY_TOKEN_BUDGET;
  delete process.env.LOCAL_TZ;
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

function fakeLlmTransport(
  steps: Array<{ text: string; inputTokens?: number; outputTokens?: number } | Error>,
): LlmTransport & { calls: Array<{ system: string; user: string }> } {
  const calls: Array<{ system: string; user: string }> = [];
  return {
    model: "deepseek-test",
    calls,
    async chat(input) {
      calls.push(input);
      const step = steps[Math.min(calls.length - 1, steps.length - 1)]!;
      if (step instanceof Error) throw step;
      return {
        text: step.text,
        usage: { inputTokens: step.inputTokens ?? 100, outputTokens: step.outputTokens ?? 20 },
      };
    },
  };
}

describe("MeteredLlmPort 无回执调用与日预算门控（AD-3 / AD-7）", () => {
  it("直调 complete（caller=meta）：成功写 usage_log，累计触顶后 isLlmBudgetPaused 为真并拒调，LOCAL_TZ 次日自动恢复", async () => {
    process.env.LLM_DAILY_TOKEN_BUDGET = "150";
    process.env.LOCAL_TZ = "Asia/Shanghai";
    const { BudgetPaused, createMeteredLlm, isLlmBudgetPaused } = await import(
      "../src/shared/ports/metering"
    );

    const transport = fakeLlmTransport([
      { text: "草稿一", inputTokens: 120, outputTokens: 30 },
      { text: "次日草稿", inputTokens: 40, outputTokens: 10 },
    ]);
    const llm = createMeteredLlm(db, transport);

    expect(isLlmBudgetPaused(db, NOW)).toBe(false);
    const r1 = await llm.complete({
      caller: "meta",
      roleId: "role-a",
      system: "sys",
      user: "usr",
      now: NOW,
    });
    expect(r1).toEqual({ text: "草稿一", usage: { inputTokens: 120, outputTokens: 30 } });

    const ledger = db
      .prepare("SELECT caller, role_id, model, input_tokens, output_tokens FROM usage_log")
      .all() as Array<Record<string, unknown>>;
    expect(ledger).toEqual([
      {
        caller: "meta",
        role_id: "role-a",
        model: "deepseek-test",
        input_tokens: 120,
        output_tokens: 30,
      },
    ]);

    // 120 + 30 = 150 恰达上限 → 预算暂停，再次调用零网络传输即抛 BudgetPaused
    expect(isLlmBudgetPaused(db, NOW)).toBe(true);
    await expect(
      llm.complete({ caller: "meta", roleId: null, system: "sys", user: "usr2", now: NOW }),
    ).rejects.toBeInstanceOf(BudgetPaused);
    expect(transport.calls).toHaveLength(1);

    // Asia/Shanghai 次日 00:05（UTC 2026-01-03T16:05:00Z）自动恢复
    const nextDay = "2026-01-03T16:05:00.000Z";
    expect(isLlmBudgetPaused(db, nextDay)).toBe(false);
    const r2 = await llm.complete({
      caller: "meta",
      roleId: null,
      system: "sys",
      user: "usr2",
      now: nextDay,
    });
    expect(r2.text).toBe("次日草稿");
    expect(transport.calls).toHaveLength(2);
  });

  it("无回执调用传输抛错：原样抛出且不写 usage_log", async () => {
    const { createMeteredLlm } = await import("../src/shared/ports/metering");
    const transport = fakeLlmTransport([new Error("HTTP 503")]);
    const llm = createMeteredLlm(db, transport);

    await expect(
      llm.complete({ caller: "meta", roleId: null, system: "s", user: "u", now: NOW }),
    ).rejects.toThrow("HTTP 503");
    const n = db.prepare("SELECT COUNT(*) AS n FROM usage_log").get() as { n: number };
    expect(n.n).toBe(0);
  });
});

describe("MeteredLlmPort 回执状态机、跨路径复用与人工重评恢复（AD-7）", () => {
  it("Backfill 与实时评估共享回执缓存，而 usage_log 如实区分 backfill 与 evaluate；缓存命中优先于日预算门控", async () => {
    process.env.LLM_DAILY_TOKEN_BUDGET = "100";
    const { BudgetPaused, createMeteredLlm } = await import("../src/shared/ports/metering");
    const transport = fakeLlmTransport([{ text: '{"score":5,"action_note":"追"}', inputTokens: 90, outputTokens: 30 }]);
    const llm = createMeteredLlm(db, transport);

    // 首次由 Backfill 触发：写 usage_log(caller='backfill')，总计 120 > 100 预算已满
    const first = await llm.complete({
      caller: "backfill",
      roleId: "role-1",
      system: "幕僚规范",
      user: "标题：A\n正文：B",
      now: NOW,
      receipt: { promptVersion: "pv00000001", attemptTag: "a0" },
    });
    expect(first).toEqual({
      outcome: "ok",
      text: '{"score":5,"action_note":"追"}',
      usage: { inputTokens: 90, outputTokens: 30 },
      cached: false,
    });
    const usage = db.prepare("SELECT caller, role_id FROM usage_log").all();
    expect(usage).toEqual([{ caller: "backfill", role_id: "role-1" }]);

    // 预算虽已耗尽，实时评估命中同键 completed 回执仍零成本放行，不调传输、不增记 usage_log
    const replay = await llm.complete({
      caller: "evaluate",
      roleId: "role-1",
      system: "幕僚规范",
      user: "标题：A\n正文：B",
      now: NOW,
      receipt: { promptVersion: "pv00000001", attemptTag: "a0" },
    });
    expect(replay).toEqual({
      outcome: "ok",
      text: '{"score":5,"action_note":"追"}',
      usage: { inputTokens: 90, outputTokens: 30 },
      cached: true,
    });
    expect(transport.calls).toHaveLength(1);
    expect((db.prepare("SELECT COUNT(*) AS n FROM usage_log").get() as { n: number }).n).toBe(1);

    // 未命中回执的新输入遇预算耗尽：在写 pending 回执前抛 BudgetPaused（不留孤儿 pending）
    await expect(
      llm.complete({
        caller: "evaluate",
        roleId: "role-1",
        system: "幕僚规范",
        user: "标题：全新情报\n正文：C",
        now: NOW,
        receipt: { promptVersion: "pv00000001", attemptTag: "a0" },
      }),
    ).rejects.toBeInstanceOf(BudgetPaused);
    const pendingCount = db
      .prepare("SELECT COUNT(*) AS n FROM llm_receipts WHERE status = 'pending'")
      .get() as { n: number };
    expect(pendingCount.n).toBe(0);
  });

  it("传输异常置 unknown：自动重跑绝不重发；手动重评（retryUnknown=true）重发覆盖并正常记账", async () => {
    const { createMeteredLlm } = await import("../src/shared/ports/metering");
    const transport = fakeLlmTransport([
      new Error("socket timeout"),
      { text: '{"score":4,"action_note":"已恢复"}', inputTokens: 50, outputTokens: 10 },
    ]);
    const llm = createMeteredLlm(db, transport);

    const req = {
      caller: "evaluate" as const,
      roleId: "role-1",
      system: "规范",
      user: "情报一",
      now: NOW,
      receipt: { promptVersion: "pv1", attemptTag: "a0" as const },
    };

    // 1) 传输超时 → unknown，零 usage_log
    expect(await llm.complete(req)).toEqual({ outcome: "unknown" });
    expect(transport.calls).toHaveLength(1);
    expect((db.prepare("SELECT COUNT(*) AS n FROM usage_log").get() as { n: number }).n).toBe(0);

    // 2) 自动重跑（如 Backfill 或租约重领，retryUnknown 缺省 false）→ 保持 unknown，绝不自动重发
    expect(await llm.complete({ ...req, caller: "backfill" })).toEqual({ outcome: "unknown" });
    expect(transport.calls).toHaveLength(1);

    // 3) 指挥官手动重评（retryUnknown: true）→ 允许重发并覆盖为 completed
    const recovered = await llm.complete({
      ...req,
      receipt: { ...req.receipt, retryUnknown: true },
    });
    expect(recovered).toEqual({
      outcome: "ok",
      text: '{"score":4,"action_note":"已恢复"}',
      usage: { inputTokens: 50, outputTokens: 10 },
      cached: false,
    });
    expect(transport.calls).toHaveLength(2);
    expect((db.prepare("SELECT COUNT(*) AS n FROM usage_log").get() as { n: number }).n).toBe(1);
  });

  it("pending <30 分钟返回 skipped；≥30 分钟落库封存为 unknown，随后可被 retryUnknown=true 恢复", async () => {
    const { createMeteredLlm } = await import("../src/shared/ports/metering");
    const { createHash } = await import("node:crypto");
    const { ulid } = await import("ulidx");
    const hash = createHash("sha256").update("规范情报二").digest("hex");
    db.prepare(
      "INSERT INTO llm_receipts (id, logic_key, caller, role_id, prompt_version, status, model, created_at) VALUES (?, ?, 'evaluate', 'r1', 'pv1', 'pending', 'm', ?)",
    ).run(ulid(), `evaluate:r1:pv1:${hash}:a0`, "2026-01-03T09:45:00.000Z"); // 15 分钟前

    const transport = fakeLlmTransport([{ text: '{"score":3,"action_note":"ok"}', inputTokens: 20, outputTokens: 5 }]);
    const llm = createMeteredLlm(db, transport);

    // 15 分钟内：skipped，零调用
    expect(
      await llm.complete({
        caller: "evaluate",
        roleId: "r1",
        system: "规范",
        user: "情报二",
        now: NOW,
        receipt: { promptVersion: "pv1", attemptTag: "a0" },
      }),
    ).toEqual({ outcome: "skipped" });
    expect(transport.calls).toHaveLength(0);

    // 推进到 31 分钟后：陈旧 pending 被封存为 unknown 且不自动重发
    const later = "2026-01-03T10:16:00.000Z";
    expect(
      await llm.complete({
        caller: "evaluate",
        roleId: "r1",
        system: "规范",
        user: "情报二",
        now: later,
        receipt: { promptVersion: "pv1", attemptTag: "a0" },
      }),
    ).toEqual({ outcome: "unknown" });
    const row = db.prepare("SELECT status FROM llm_receipts").get() as { status: string };
    expect(row.status).toBe("unknown");
    expect(transport.calls).toHaveLength(0);

    // 手动重评可恢复该封存行
    const ok = await llm.complete({
      caller: "evaluate",
      roleId: "r1",
      system: "规范",
      user: "情报二",
      now: later,
      receipt: { promptVersion: "pv1", attemptTag: "a0", retryUnknown: true },
    });
    expect(ok.outcome).toBe("ok");
    expect(transport.calls).toHaveLength(1);
  });
});

describe("MeteredEmbeddingPort 批量截断、台账与 LLM 预算隔离（AD-7 / AD-16）", () => {
  it("逐条截断 4000 字、空批短路、成功记 caller=aggregate、失败零记账，且与 LLM 日预算互不干扰", async () => {
    process.env.LLM_DAILY_TOKEN_BUDGET = "100";
    const { createMeteredEmbedding, createMeteredLlm, isLlmBudgetPaused } = await import(
      "../src/shared/ports/metering"
    );

    const batches: string[][] = [];
    let shouldFail = false;
    const embedTransport: EmbeddingTransport = {
      model: "embedding-3-test",
      async embedMany(texts) {
        if (shouldFail) throw new Error("embedding HTTP 429");
        batches.push(texts);
        return {
          vectors: texts.map((_, i) => [i + 1, 0.5]),
          usage: { inputTokens: 500, outputTokens: 0 }, // 500 >> 100（LLM 预算上限）
        };
      },
    };
    const embed = createMeteredEmbedding(db, embedTransport);

    // 1) 空批短路：零网络、零 usage_log
    const empty = await embed.embedBatch({ texts: [], now: NOW });
    expect(empty).toEqual({ vectors: [], usage: { inputTokens: 0, outputTokens: 0 } });
    expect(batches).toHaveLength(0);

    // 2) 超长文本截断 4000 字 + 500 tokens 入 usage_log(caller='aggregate')，但 LLM 日预算仍未暂停
    const r1 = await embed.embedBatch({ texts: ["短文本", "长".repeat(4500)], now: NOW });
    expect(r1.vectors).toEqual([[1, 0.5], [2, 0.5]]);
    expect(batches[0]![1]!.length).toBe(4000);
    expect(isLlmBudgetPaused(db, NOW)).toBe(false);

    // 3) 把 LLM 预算用满（100 tokens），embedBatch 依然不受 LLM 预算门控阻断
    const llm = createMeteredLlm(
      db,
      fakeLlmTransport([{ text: "ok", inputTokens: 80, outputTokens: 20 }]),
    );
    await llm.complete({ caller: "meta", roleId: null, system: "s", user: "u", now: NOW });
    expect(isLlmBudgetPaused(db, NOW)).toBe(true);

    const r2 = await embed.embedBatch({ texts: ["预算暂停期间照常嵌入"], now: NOW });
    expect(r2.vectors).toHaveLength(1);

    // 4) 传输报错：原样抛出且不新增 usage_log
    shouldFail = true;
    await expect(embed.embedBatch({ texts: ["x"], now: NOW })).rejects.toThrow("embedding HTTP 429");

    const aggRows = db
      .prepare("SELECT model, input_tokens FROM usage_log WHERE caller = 'aggregate'")
      .all();
    expect(aggRows).toEqual([
      { model: "embedding-3-test", input_tokens: 500 },
      { model: "embedding-3-test", input_tokens: 500 },
    ]);
  });
});
