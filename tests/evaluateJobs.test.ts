import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Db } from "../src/shared/db/connection";

// 缝 A：job 编排——fan-out 只装活跃幕僚（FR-21）、Backfill 24h 幂等原子不推送（FR-12~14）、预算暂停退回 pending。
const NOW = "2026-01-03T00:00:00.000Z";
let dir: string;
let db: Db;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "octopus-ejob-"));
  const { openDb } = await import("../src/shared/db/connection");
  const { runMigrations } = await import("../src/shared/db/migrate");
  db = openDb(join(dir, "ejob.db"));
  runMigrations(db);
});

afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

function insertRole(id: string, active = true) {
  db.prepare(
    "INSERT INTO roles (id, name, goal, compiled_system_prompt, prompt_version, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
  ).run(id, id, "g", "系统提示词", "pv1", active ? 1 : 0, NOW, NOW);
}

function insertItem(id: string, discoveredAt = NOW) {
  db.prepare(
    "INSERT INTO items (id, title, body_clean, created_at) VALUES (?, ?, ?, ?)",
  ).run(id, `T-${id}`, "正文", discoveredAt);
}

function fakeTransport(score = 5) {
  const calls: string[] = [];
  return {
    model: "test-llm",
    calls,
    async chat() {
      calls.push("x");
      return { text: JSON.stringify({ score, action_note: "n" }), usage: { inputTokens: 10, outputTokens: 2 } };
    },
  };
}

describe("evaluate job 编排（fan-out / Backfill / 预算暂停 / 手动重评恢复）", async () => {
  const { runEvaluateJob } = await import("../src/modules/pipeline/evaluateStage");
  const { enqueue, claimNext } = await import("../src/modules/pipeline/jobs");
  const { createMeteredLlm } = await import("../src/shared/ports/metering");

  it("evaluate.item：读活跃幕僚×情报评估；归档幕僚零装载（FR-21）", async () => {
    insertRole("r1", true);
    insertRole("r2", false); // 归档
    insertItem("i1");
    enqueue(db, { type: "evaluate.item", payload: { itemId: "i1", roleId: "r1" }, now: NOW });
    const job = claimNext(db, { now: NOW })!;
    const transport = fakeTransport(5);
    const r = await runEvaluateJob(db, job, createMeteredLlm(db, transport), NOW);
    expect(r.evaluated).toBe(1);
    expect(transport.calls.length).toBe(1);
    const row = db.prepare("SELECT state, score, origin FROM evaluations WHERE item_id='i1' AND role_id='r1'").get() as any;
    expect(row.state).toBe("scored");
    expect(row.origin).toBe("realtime");
    // 归档幕僚：无评估行（零装载零成本）
    expect(db.prepare("SELECT COUNT(*) AS n FROM evaluations WHERE role_id='r2'").get()).toEqual({ n: 0 });
  });

  it("预算触顶 → job 退回 pending（次日续跑，FR-23）", async () => {
    process.env.LLM_DAILY_TOKEN_BUDGET = "50";
    try {
      insertRole("r1");
      insertItem("i2");
      const { ulid } = await import("ulidx");
      db.prepare("INSERT INTO usage_log (id, caller, model, input_tokens, output_tokens, created_at) VALUES (?, 'evaluate', 'm', 60, 0, ?)").run(ulid(), NOW);
      enqueue(db, { type: "evaluate.item", payload: { itemId: "i2", roleId: "r1" }, now: NOW });
      const job = claimNext(db, { now: NOW })!;
      const transport = fakeTransport(5);
      await runEvaluateJob(db, job, createMeteredLlm(db, transport), NOW);
      expect(transport.calls.length).toBe(0);
      const j = db.prepare("SELECT status FROM jobs WHERE id=?").get(job.id) as any;
      expect(j.status).toBe("pending"); // 退回，次日窗口自然恢复
    } finally {
      delete process.env.LLM_DAILY_TOKEN_BUDGET;
    }
  });

  it("Backfill：24h 窗口全部情报、幂等 dedupe、原子提交、origin=backfill 且 usage_log.caller=backfill（FR-12~14 / AD-7）", async () => {
    insertRole("rb");
    insertItem("b1", "2026-01-02T23:00:00.000Z"); // 24h 内
    insertItem("b2", "2026-01-01T00:00:00.000Z"); // 48h 前 → 窗口外
    insertItem("b3", "2026-01-02T20:00:00.000Z");
    // 重复入队同日同幕僚 → 幂等（dedupe key）
    const { enqueue: eq2 } = await import("../src/modules/pipeline/jobs");
    const first = eq2(db, { type: "evaluate.backfill", dedupeKey: "backfill:rb:2026-01-03", payload: { roleId: "rb", since: "2026-01-02T00:00:00.000Z" }, now: NOW });
    const again = eq2(db, { type: "evaluate.backfill", dedupeKey: "backfill:rb:2026-01-03", payload: { roleId: "rb", since: "2026-01-02T00:00:00.000Z" }, now: NOW });
    expect(first.queued).toBe(true);
    expect(again.queued).toBe(false);
    const job = claimNext(db, { now: NOW })!;
    const transport = fakeTransport(5); // score 5：不触发边界重采样（4 会 2 次/条，FR-22）
    await runEvaluateJob(db, job, createMeteredLlm(db, transport), NOW);
    expect(transport.calls.length).toBe(2); // b1+b3（b2 窗口外）
    const rows = db.prepare("SELECT item_id, origin FROM evaluations WHERE role_id='rb' ORDER BY item_id").all() as any[];
    expect(rows.map((r) => r.item_id)).toEqual(["b1", "b3"]);
    expect(rows.every((r) => r.origin === "backfill")).toBe(true);
    const callers = db.prepare("SELECT DISTINCT caller FROM usage_log WHERE role_id='rb'").all() as Array<{ caller: string }>;
    expect(callers).toEqual([{ caller: "backfill" }]);
  });

  it("unknown 回执：自动 Backfill 绝不重发，submitReEvaluate 手动重评重发恢复（AD-7 / FR-22）", async () => {
    const { submitReEvaluate } = await import("../src/modules/command/submit");
    insertRole("r1");
    insertItem("i-unk");

    let n = 0;
    const flakyTransport = {
      model: "test-llm",
      async chat() {
        n++;
        if (n === 1) throw new Error("network reset");
        return { text: JSON.stringify({ score: 5, action_note: "恢复成功" }), usage: { inputTokens: 15, outputTokens: 5 } };
      },
    };
    const llm = createMeteredLlm(db, flakyTransport);

    // 1) 首采网络中断 → unknown 回执 + failed 评估
    enqueue(db, { type: "evaluate.item", payload: { itemId: "i-unk", roleId: "r1" }, now: NOW });
    await runEvaluateJob(db, claimNext(db, { now: NOW })!, llm, NOW);
    expect(n).toBe(1);
    expect((db.prepare("SELECT state FROM evaluations WHERE item_id='i-unk'").get() as any).state).toBe("failed");

    // 2) 自动 Backfill 重扫同一条 → 绝不自动重发 unknown
    enqueue(db, {
      type: "evaluate.backfill",
      dedupeKey: "backfill:r1:2026-01-03",
      payload: { roleId: "r1", since: "2026-01-02T00:00:00.000Z" },
      now: NOW,
    });
    await runEvaluateJob(db, claimNext(db, { now: NOW })!, llm, NOW);
    expect(n).toBe(1);
    expect((db.prepare("SELECT state FROM evaluations WHERE item_id='i-unk'").get() as any).state).toBe("failed");

    // 3) 指挥官点手动重评 → payload 携带 manual: true → 重发恢复为 scored
    const submitted = submitReEvaluate(db, "i-unk", "r1", NOW);
    expect(submitted.queued).toBe(true);
    await runEvaluateJob(db, claimNext(db, { now: NOW })!, llm, NOW);
    expect(n).toBe(2);
    const recovered = db.prepare("SELECT state, score, action_note FROM evaluations WHERE item_id='i-unk'").get() as any;
    expect(recovered).toEqual({ state: "scored", score: 5, action_note: "恢复成功" });
  });
});
