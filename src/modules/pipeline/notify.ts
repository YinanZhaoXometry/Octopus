import { ulid } from "ulidx";
import type { Db } from "../../shared/db/connection";
import { envStr, localDate } from "../../shared/platform/env";
import type { PushPort } from "../../shared/ports/push";
import { logEvent } from "../../shared/platform/log";

/**
 * 通知判据（AD-13 唯一判据）：仅在 evaluate realtime 的 scored≥阈值 时调用。
 * 发送条件 = origin=realtime ∧ 无 sent 行 ∧ 幕僚仍活跃 ∧ 免打扰判定；
 * 窗口外 → 多通道发送（webpush 按订阅循环、bark/telegram 各一次）→ pushed 行；
 * 窗口内 → dnd 行（静默即记账，FR-26 不补推）；
 * backfill/低分/失败 不进本函数；全通道未配置 → 只记日志不写行（零通道不烧首达，
 * epic-10 由「零订阅不烧首达」泛化）；通道级失败互不拖累，「发送即记账」原样。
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
    channels: PushPort[];
    roleId: string;
    itemId: string;
    origin: "realtime" | "backfill";
    score: number;
    actionNote: string | null;
    now: string;
  },
): Promise<NotifyOutcome> {
  // 判据 1a：仅 realtime（FR-14 backfill 不推送）
  if (deps.origin !== "realtime") return "skipped";
  // 判据 3 前置（epic-11）：阈值按战区——行内 COALESCE(score_threshold,4)，判据 1b 用它
  const role = db
    .prepare("SELECT name, COALESCE(score_threshold, 4) AS threshold FROM roles WHERE id = ? AND is_active = 1")
    .get(deps.roleId) as { name: string; threshold: number } | undefined;
  if (!role) return "skipped";
  if (deps.score < role.threshold) return "skipped";
  // 判据 2：首达唯一（notifications UK =「已推」唯一判据）
  const sent = db
    .prepare("SELECT origin FROM notifications WHERE item_id = ? AND role_id = ?")
    .get(deps.itemId, deps.roleId);
  if (sent) return "already";
  // 全通道未配置（webpush/bark/telegram 皆缺）：只记日志，不写行——恢复后仅对新评估生效
  if (deps.channels.length === 0) {
    logEvent({
      module: "pipeline",
      stage: "notify.unavailable",
      itemId: deps.itemId,
      roleId: deps.roleId,
      detail: "未配置任何推送通道，跳过且不记账（高优仍计角标）",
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
  const payload = {
    title: `${role.name} · 高优情报`,
    body: deps.actionNote ?? "",
    url: `${base}/?theater=${deps.roleId}&item=${deps.itemId}`,
  };
  const subs = deps.channels.filter((c) => c.name === "webpush")
    ? (db.prepare("SELECT endpoint, p256dh, auth FROM push_subscriptions").all() as Array<{
        endpoint: string;
        p256dh: string;
        auth: string;
      }>)
    : [];
  // 零可达通道：仅 webpush 在场而零订阅 → 无任何送达可能，不写行（烧首达语义不成立）
  const hasDirect = deps.channels.some((c) => c.name !== "webpush");
  if (!hasDirect && subs.length === 0) {
    logEvent({ module: "pipeline", stage: "notify.no-subscription", itemId: deps.itemId, roleId: deps.roleId });
    return "skipped";
  }
  let anySent = false;
  for (const channel of deps.channels) {
    const targets =
      channel.name === "webpush"
        ? subs.map((s) => JSON.stringify({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }))
        : [""];
    for (const target of targets) {
      try {
        await channel.send(target, payload);
        anySent = true;
      } catch (e) {
        logEvent({
          module: "pipeline",
          stage: "notify.send-error",
          itemId: deps.itemId,
          detail: `${channel.name}: ${String(e).slice(0, 180)}`,
        });
      }
    }
  }
  // AD-13：发送即记账（即便全部失败——「首达推一次」语义按判据时刻计，重推由人工重评路径承担）
  db.prepare(
    "INSERT OR IGNORE INTO notifications (item_id, role_id, origin, pushed_at) VALUES (?, ?, 'pushed', ?)",
  ).run(deps.itemId, deps.roleId, deps.now);
  logEvent({ module: "pipeline", stage: "notify.pushed", itemId: deps.itemId, roleId: deps.roleId, channels: deps.channels.map((c) => c.name), anySent });
  return "pushed";
}
