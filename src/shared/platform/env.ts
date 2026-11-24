/** env 读值辅助：整数缺省（AD-18④ 闭环盯着这里的读值，模板同 commit 加行）。 */
export function envInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** 字符串 env 缺省（AD-18④ 闭环盯住）。 */
export function envStr(name: string, fallback: string): string {
  return process.env[name] || fallback;
}

/** 今天在该时区的日期（YYYY-MM-DD）；用于 LOCAL_TZ 日窗（预算/Backfill dedupe）。 */
export function localDate(nowIso: string, tz: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(nowIso));
}
