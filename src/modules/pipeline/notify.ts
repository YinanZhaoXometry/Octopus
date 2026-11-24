import { ulid } from "ulidx";
import type { Db } from "../../shared/db/connection";
import { envStr, localDate } from "../../shared/platform/env";
import type { PushPort } from "../../shared/ports/push";
import { logEvent } from "../../shared/platform/log";

/**
 * 通知判据（AD-13 唯一判据）：仅在 evaluate realtime 的 scored≥4 时调用。
 * 发送条件 = origin=realtime ∧ 无 sent 行 ∧ 幕僚仍活跃 ∧ 免打扰判定；
 * 窗口外 → push → pushed 行；窗口内 → dnd 行（静默即记账，FR-26 不补推）；
 * backfill/低分/失败 不进本函数；无 push 端口（无 VAPID）→ 只记日志不写行。
 */

export type NotifyOutcome = "pushed" | "dnd" | "already" | "skipped";

/** 免打扰窗口判定："HH:MM-HH:MM"（可跨午夜），LOCAL_TZ 本地时刻。 */
export function inDndWindow(nowIso: string, window: string, tz: string): boolean {
  const m = window.match(/^(\d{2}:\d{2})-(\d{2}:\d{2})$/);
  if (!m) return false;
  const nowLocal = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(nowIso));
  const cur = nowLocal.split(":").reduce((s, x) => s * 60 + Number(x), 0);
  const [a, b] = [m[1], m[2]].map((s) => s.split(":").reduce((v, x) => v * 60 + Number(x), 0));
  if (a <= b) return cur >= a && cur < b;
  return cur >= a || cur < b; // 跨午夜
}

function dndWindow(db: Db): string {
  const row = db.prepare("SELECT value FROM preferences WHERE key = 'dnd'").get() as { value: string } | undefined;
  return row?.value ?? "23:00-08:00";
}

export async function notifyScored(
  db: Db,
  deps: {
    push: PushPort | null;
    roleId: string;
    itemId: string;
    origin: "realtime" | "backfill";
    score: number;
    actionNote: string | null;
    now: string;
  },
): Promise<NotifyOutcome> {
  // 判据 1：仅 realtime（FR-14 backfill 不推送）
  if (deps.origin !== "realtime" || deps.score < 4) return "skipped";
  // 判据 2：首达唯一（notifications UK =「已推」唯一判据）
  const sent = db
    .prepare("SELECT origin FROM notifications WHERE item_id = ? AND role_id = ?")
    .get(deps.itemId, deps.roleId);
  if (sent) return "already";
  // 判据 3：幕僚仍活跃（归档中放弃）
  const role = db.prepare("SELECT name FROM roles WHERE id = ? AND is_active = 1").get(deps.roleId) as
    | { name: string }
    | undefined;
  if (!role) return "skipped";
  // 无推送通道（无 VAPID）：只记日志，不写行——恢复后仅对新评估生效
  if (!deps.push) {
    logEvent({
      module: "pipeline",
      stage: "notify.unavailable",
      itemId: deps.itemId,
      roleId: deps.roleId,
      detail: "未配置 VAPID key，跳过推送且不记账（高优仍计角标）",
    });
    return "skipped";
  }
  // 判据 4：免打扰窗口（静默即记账）
  const tz = envStr("LOCAL_TZ", "Asia/Shanghai");
  const inDnd = inDndWindow(deps.now, dndWindow(db), tz);
  if (inDnd) {
    db.prepare(
      "INSERT OR IGNORE INTO notifications (item_id, role_id, origin, pushed_at) VALUES (?, ?, 'dnd', ?)",
    ).run(deps.itemId, deps.roleId, deps.now);
    logEvent({ module: "pipeline", stage: "notify.dnd", itemId: deps.itemId, roleId: deps.roleId });
    return "dnd";
  }
  const base = envStr("PUBLIC_BASE_URL", "http://localhost:3000");
  const subs = db.prepare("SELECT endpoint, p256dh, auth FROM push_subscriptions").all() as Array<{
    endpoint: string;
    p256dh: string;
    auth: string;
  }>;
  if (subs.length === 0) {
    // 零订阅 = 无通道：不写行（写 pushed 等于烧掉首达一次却零送达）——订阅后新评估照常推
    logEvent({ module: "pipeline", stage: "notify.no-subscription", itemId: deps.itemId, roleId: deps.roleId });
    return "skipped";
  }
  const payload = {
    title: `${role.name} · 高优情报`,
    body: deps.actionNote ?? "",
    url: `${base}/?theater=${deps.roleId}&item=${deps.itemId}`,
  };
  let anySent = false;
  for (const s of subs) {
    try {
      await deps.push.send(JSON.stringify({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }), payload);
      anySent = true;
    } catch (e) {
      logEvent({
        module: "pipeline",
        stage: "notify.send-error",
        itemId: deps.itemId,
        detail: String(e).slice(0, 200),
      });
    }
  }
  // AD-13：发送即记账（即便所有订阅都失败——「首达推一次」语义按判据时刻计，重推由人工重评路径承担）
  db.prepare(
    "INSERT OR IGNORE INTO notifications (item_id, role_id, origin, pushed_at) VALUES (?, ?, 'pushed', ?)",
  ).run(deps.itemId, deps.roleId, deps.now);
  logEvent({ module: "pipeline", stage: "notify.pushed", itemId: deps.itemId, roleId: deps.roleId, subs: subs.length, anySent });
  return anySent ? "pushed" : "pushed";
}
