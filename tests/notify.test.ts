import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Db } from "../src/shared/db/connection";

// 缝 A + fake push 端口：AD-13 判据链（首达推一次/免打扰记账不补推/backfill 不进/归档不推）。
const NOW = "2026-01-03T00:00:00.000Z"; // UTC 00:00 = Asia/Shanghai 08:00 → 非免打扰
let dir: string;
let db: Db;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "octopus-notify-"));
  const { openDb } = await import("../src/shared/db/connection");
  const { runMigrations } = await import("../src/shared/db/migrate");
  db = openDb(join(dir, "notify.db"));
  runMigrations(db);
  db.prepare(
    "INSERT INTO roles (id, name, goal, compiled_system_prompt, prompt_version, is_active, created_at, updated_at) VALUES ('r1','求职幕僚','g','s','pv1',1,?,?)",
  ).run(NOW, NOW);
});

afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

function fakePush(name: "webpush" | "bark" | "telegram" = "webpush") {
  const sends: Array<{ target: string; payload: unknown }> = [];
  return {
    name,
    sends,
    async send(target: string, payload: unknown) {
      sends.push({ target, payload });
    },
  };
}

function insertSubscription() {
  db.prepare(
    "INSERT INTO push_subscriptions (id, endpoint, p256dh, auth, created_at) VALUES ('sub1','https://push.example/e','k','a',?)",
  ).run(NOW);
}

async function notify(itemId = "i-1", channels: unknown | unknown[] = [fakePush()], now = NOW, origin = "realtime") {
  const { notifyScored } = await import("../src/modules/pipeline/notify");
  const chans = (Array.isArray(channels) ? channels : [channels]) as never[];
  return notifyScored(db, {
    channels: chans,
    roleId: "r1",
    itemId,
    origin: origin as "realtime" | "backfill",
    score: 5,
    actionNote: "立即跟进",
    now,
  });
}

describe("通知判据（AD-13 唯一判据 + FR-25/26）", () => {
  it("realtime≥4 窗口外 → 推送一次 + pushed 行（payload 深链/幕僚名/action_note）", async () => {
    insertItem("i-1");
    insertSubscription();
    const push = fakePush();
    const r = await notify("i-1", push);
    expect(r).toBe("pushed");
    expect(push.sends).toHaveLength(1);
    const p = push.sends[0].payload as { title: string; body: string; url: string };
    expect(p.title).toContain("求职幕僚");
    expect(p.body).toBe("立即跟进");
    expect(p.url).toContain("theater=r1");
    expect(p.url).toContain("item=i-1");
    const row = db.prepare("SELECT origin FROM notifications WHERE item_id='i-1' AND role_id='r1'").get() as any;
    expect(row.origin).toBe("pushed");
  });

  it("首达唯一：第二次通知同 (item,role) 不再推（UK 判据）", async () => {
    insertItem("i-2");
    insertSubscription();
    const push = fakePush();
    await notify("i-2", push);
    const r2 = await notify("i-2", push);
    expect(r2).toBe("already");
    expect(push.sends).toHaveLength(1);
  });

  it("免打扰窗口内 → dnd 行、零发送（静默即记账，FR-26）", async () => {
    insertItem("i-3");
    // 2026-01-02T20:00Z = 上海 04:00 → 窗口内
    const push = fakePush();
    const r = await notify("i-3", push, "2026-01-02T20:00:00.000Z");
    expect(r).toBe("dnd");
    expect(push.sends).toHaveLength(0);
    const row = db.prepare("SELECT origin FROM notifications WHERE item_id='i-3'").get() as any;
    expect(row.origin).toBe("dnd");
  });

  it("backfill 不进通知（FR-14）；低分不进；归档幕僚不进（AD-13）", async () => {
    insertItem("i-4");
    const push = fakePush();
    expect(await notify("i-4", push, NOW, "backfill")).toBe("skipped");
    expect(await notify("i-4", push)).toBe("skipped"); // 未订阅 → 无通道 skip（不写行）
    insertSubscription();
    expect(await notify("i-4", push)).toBe("pushed");
    db.prepare("UPDATE roles SET is_active=0 WHERE id='r1'").run();
    insertItem("i-5");
    const r3 = await notify("i-5", push);
    expect(r3).toBe("skipped");
    expect(push.sends).toHaveLength(1); // 只有 i-4 那一次
  });

  it("dnd 窗口判定纯函数：跨午夜 23:00-08:00；同日 12:00-14:00", async () => {
    const { inDndWindow } = await import("../src/modules/pipeline/notify");
    // 上海=UTC+8：本地 23:00=15:00Z；本地 03:00=前日 19:00Z；本地 12:00=04:00Z；本地 13:00=05:00Z
    expect(inDndWindow("2026-01-03T15:00:00.000Z", "23:00-08:00", "Asia/Shanghai")).toBe(true);
    expect(inDndWindow("2026-01-02T19:00:00.000Z", "23:00-08:00", "Asia/Shanghai")).toBe(true);
    expect(inDndWindow("2026-01-03T04:00:00.000Z", "23:00-08:00", "Asia/Shanghai")).toBe(false);
    expect(inDndWindow("2026-01-03T04:00:00.000Z", "12:00-14:00", "Asia/Shanghai")).toBe(true);
    expect(inDndWindow("2026-01-03T06:00:00.000Z", "12:00-14:00", "Asia/Shanghai")).toBe(false);
  });
});

function insertItem(id: string) {
  db.prepare("INSERT INTO items (id, title, created_at) VALUES (?, ?, ?)").run(id, `T-${id}`, NOW);
}

describe("多通道（epic-10：判据链零改动，发送面通道数组）", () => {
  it("全通道未配置（空数组）→ skip 不写行（泛化「零订阅不烧首达」）", async () => {
    insertItem("i-m1");
    const r = await notify("i-m1", []);
    expect(r).toBe("skipped");
    const n = db.prepare("SELECT COUNT(*) AS n FROM notifications").get() as { n: number };
    expect(n.n).toBe(0);
  });

  it("webpush 零订阅但 bark 可用 → 照常发送并记 pushed", async () => {
    insertItem("i-m2");
    const bark = fakePush("bark");
    const r = await notify("i-m2", [fakePush("webpush"), bark]);
    expect(r).toBe("pushed");
    expect(bark.sends).toHaveLength(1);
    expect(bark.sends[0].payload).toMatchObject({ body: "立即跟进" });
    const row = db.prepare("SELECT origin FROM notifications WHERE item_id='i-m2'").get() as any;
    expect(row.origin).toBe("pushed");
  });

  it("通道失败互不拖累：webpush 抛错、bark 照发、pushed 照记（发送即记账）", async () => {
    insertItem("i-m3");
    const failing = { ...fakePush("webpush"), async send() { throw new Error("webpush down"); } };
    const bark = fakePush("bark");
    const r = await notify("i-m3", [failing, bark]);
    expect(r).toBe("pushed");
    expect(bark.sends).toHaveLength(1);
    const row = db.prepare("SELECT origin FROM notifications WHERE item_id='i-m3'").get() as any;
    expect(row.origin).toBe("pushed");
  });

  it("多通道全达：webpush（按订阅）+ telegram 各一次", async () => {
    insertItem("i-m4");
    insertSubscription();
    const wp = fakePush("webpush");
    const tg = fakePush("telegram");
    await notify("i-m4", [wp, tg]);
    expect(wp.sends).toHaveLength(1); // 按订阅循环：1 订阅 1 发
    expect(tg.sends).toHaveLength(1);
  });
});

describe("阈值按战区差异化（epic-11：行内 COALESCE(score_threshold,4)）", () => {
  function setThreshold(roleId: string, v: number | null) {
    db.prepare("UPDATE roles SET score_threshold = ? WHERE id = ?").run(v, roleId);
  }

  it("threshold=3：score 3 即推送；threshold=5：score 4 不推（同判据链其余不变）", async () => {
    insertItem("i-t1");
    insertSubscription();
    setThreshold("r1", 3);
    const bark = fakePush("bark");
    const r1 = await notify("i-t1", [bark], NOW, "realtime");
    // notify() helper 固定 score=5——先跑 5 分（推）
    expect(r1).toBe("pushed");
    // score 3：直接调 notifyScored 用自定义 score
    insertItem("i-t2");
    const { notifyScored } = await import("../src/modules/pipeline/notify");
    const bark2 = fakePush("bark");
    const r2 = await notifyScored(db, {
      channels: [bark2],
      roleId: "r1",
      itemId: "i-t2",
      origin: "realtime",
      score: 3,
      actionNote: "边界的",
      now: NOW,
    });
    expect(r2).toBe("pushed"); // 阈值 3 → score3 是高优

    setThreshold("r1", 5);
    insertItem("i-t3");
    const bark3 = fakePush("bark");
    const r3 = await notifyScored(db, {
      channels: [bark3],
      roleId: "r1",
      itemId: "i-t3",
      origin: "realtime",
      score: 4,
      actionNote: "够不着的",
      now: NOW,
    });
    expect(r3).toBe("skipped"); // 阈值 5 → score4 不是高优
    expect(bark3.sends).toHaveLength(0);
  });
});

describe("邮件通道接入（epic-15：直发通道语义同 bark/telegram）", () => {
  it("email 通道在场（webpush 零订阅）→ 照发并记 pushed", async () => {
    insertItem("i-e1");
    const email = fakePush("email" as "webpush");
    const r = await notify("i-e1", [fakePush("webpush"), email]);
    expect(r).toBe("pushed");
    expect(email.sends).toHaveLength(1);
  });
});
