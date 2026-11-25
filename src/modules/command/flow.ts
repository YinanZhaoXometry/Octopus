/**
 * 指挥台纯逻辑（EXPERIENCE.md 行为规格的代码化）：构成裁决 + 键盘守卫。
 * 无 React、无 DOM 依赖——缝 A 可测，页面只渲染。
 */

export interface DeckCard {
  id: string;
  score: number; // 1~5；failed 卡不计角标
  title: string;
  actionNote: string;
  sources: Array<{ label: string; url: string }>;
  publishedAt: string;
  failed?: boolean; // 评估失败（流尾"待处理"区段）
}

export interface DeckOrder {
  highUnread: DeckCard[];
  highRead: DeckCard[];
  low: DeckCard[];
  failed: DeckCard[];
}

/** 构成裁决：高优未读 → 高优已读（弱化）→ 低分折叠 → 失败尾段；搁置即离场。 */
export function orderCards(
  cards: DeckCard[],
  state: { readIds: Set<string>; snoozedIds?: Set<string>; threshold?: number },
): DeckOrder {
  const threshold = state.threshold ?? 4; // 全局默认 4（epic-11：按战区差异化时由调用方传入）
  const snoozed = state.snoozedIds ?? new Set<string>();
  const sect: DeckOrder = { highUnread: [], highRead: [], low: [], failed: [] };
  const alive = cards.filter((c) => !snoozed.has(c.id));
  const byRank = (a: DeckCard, b: DeckCard) =>
    b.score - a.score || b.publishedAt.localeCompare(a.publishedAt);
  for (const c of alive) {
    if (c.failed) sect.failed.push(c);
    else if ((c.score ?? 0) >= threshold) (state.readIds.has(c.id) ? sect.highRead : sect.highUnread).push(c);
    else sect.low.push(c);
  }
  sect.highUnread.sort(byRank);
  sect.highRead.sort(byRank);
  sect.low.sort(byRank);
  return sect;
}

/**
 * UX spine「IME 与焦点作用域」：单键快捷键仅在非组合输入且焦点不在文本控件时放行；
 * Esc 例外——任何焦点态（含输入控件、组合态）都放行（输入法原生日径）。
 */
export function keyGuard(event: KeyboardEvent, target: EventTarget | null): boolean {
  if (event.key === "Escape") return true;
  if (event.isComposing) return false;
  const el = target as HTMLElement | null;
  if (!el) return true;
  const tag = el.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable) return false;
  return true;
}
