/** env 读值辅助：整数缺省（AD-18④ 闭环盯着这里的读值，模板同 commit 加行）。 */
export function envInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}
