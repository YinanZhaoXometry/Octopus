import { describe, it, expect } from "vitest";

// 构成裁决与键盘守卫是纯函数（EXPERIENCE.md 行为规格的代码化）——先测它们，UI 只是渲染。
import { orderCards, keyGuard, type DeckCard } from "../src/modules/command/flow";

const card = (id: string, score: number, opts: Partial<DeckCard> = {}): DeckCard => ({
  id,
  score,
  title: `t-${id}`,
  actionNote: "n",
  sources: [{ label: "src", url: "https://x" }],
  publishedAt: "2026-01-03T00:00:00Z",
  ...opts,
});

describe("卡片流构成裁决（EXPERIENCE：高优未读→高优已读弱化→低分折叠→失败尾段）", () => {
  it("四区段排序；已读是弱化不是消失；低分进折叠区；失败一律垫底", () => {
    const cards = [
      card("hi-unread", 5),
      card("hi-read", 4),
      card("low", 2),
      card("failed", 4, { failed: true }),
      card("hi-unread-2", 4),
      card("failed-low", 2, { failed: true }),
    ];
    const r = orderCards(cards, { readIds: new Set(["hi-read"]) });
    expect(r.highUnread.map((c) => c.id).sort()).toEqual(["hi-unread", "hi-unread-2"]);
    expect(r.highRead.map((c) => c.id)).toEqual(["hi-read"]);
    expect(r.low.map((c) => c.id)).toEqual(["low"]);
    expect(r.failed.map((c) => c.id)).toEqual(["failed", "failed-low"]);
  });

  it("搁置的卡片离开流（u 撤销即回来）", () => {
    const cards = [card("a", 5), card("b", 4)];
    const r = orderCards(cards, { readIds: new Set(), snoozedIds: new Set(["a"]) });
    expect([...r.highUnread, ...r.highRead, ...r.low, ...r.failed].map((c) => c.id)).toEqual(["b"]);
  });

  it("区段内按 score 降序再按时间降序", () => {
    const cards = [card("s4", 4), card("s5", 5), card("s4-new", 4, { publishedAt: "2026-01-04T00:00:00Z" })];
    const r = orderCards(cards, { readIds: new Set() });
    expect(r.highUnread.map((c) => c.id)).toEqual(["s5", "s4-new", "s4"]);
  });
});

describe("键盘守卫（IME 与焦点作用域先于一切键位；Esc 恒例外）", () => {
  const evt = (p: Partial<KeyboardEvent> = {}) =>
    ({
      isComposing: false,
      key: "1",
      ...p,
    }) as KeyboardEvent;

  const target = (tag: string, editable = false) =>
    ({ tagName: tag, isContentEditable: editable }) as unknown as EventTarget | null;

  it("IME 组合输入态不放行", () => {
    expect(keyGuard(evt({ isComposing: true }), target("BODY"))).toBe(false);
  });
  it("文本焦点内不放行", () => {
    expect(keyGuard(evt(), target("INPUT"))).toBe(false);
    expect(keyGuard(evt(), target("TEXTAREA"))).toBe(false);
    expect(keyGuard(evt(), target("DIV", true))).toBe(false);
  });
  it("普通态放行；Esc 在任何焦点态（含输入控件）都放行", () => {
    expect(keyGuard(evt(), target("BODY"))).toBe(true);
    expect(keyGuard(evt({ key: "Escape" }), target("INPUT"))).toBe(true);
    expect(keyGuard(evt({ key: "Escape", isComposing: true }), target("INPUT"))).toBe(true);
  });
});
