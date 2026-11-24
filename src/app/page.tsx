"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { keyGuard, orderCards, type DeckCard } from "@/modules/command/flow";
import { fixturesForTheater } from "@/modules/command/fixtures";

/**
 * 指挥台（epic-4 前半骨架）：数据面来自 fixtures；真幕僚来自 /api/roles。
 * 行为规格全部来自 UX spine（构成裁决/键盘/角标/摘要行）——Wave 2 只换数据源。
 */
interface RoleRow {
  id: string;
  name: string;
  hotkey: number | null;
}
interface Counts {
  theaters: Record<string, { highUnread: number }>;
  sourceUnhealthy: number;
  generatedAt: string;
}

const PAGE_SIZE = 10;
const SNOOZE_UNDO_MS = 5000;

export default function CommandDeck() {
  const [loading, setLoading] = useState(true);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [snoozedIds, setSnoozedIds] = useState<Set<string>>(new Set());
  const [snoozeToast, setSnoozeToast] = useState<{ id: string } | null>(null);
  const [focusedIdx, setFocusedIdx] = useState(0);
  const [lowOpen, setLowOpen] = useState(false);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [showCheat, setShowCheat] = useState(false);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [polledAt, setPolledAt] = useState<string | null>(null);
  const highlightId = useRef<string | null>(null);
  const snoozeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeIdx = roles.findIndex((r) => r.id === activeId);
  const cards: DeckCard[] = useMemo(
    () => (activeIdx >= 0 ? fixturesForTheater(activeIdx) : []),
    [activeIdx],
  );
  const sections = useMemo(
    () => orderCards(cards, { readIds, snoozedIds }),
    [cards, readIds, snoozedIds],
  );
  const flat = useMemo(
    () => [...sections.highUnread, ...sections.highRead, ...(lowOpen ? sections.low : []), ...sections.failed],
    [sections, lowOpen],
  );

  const snooze = useCallback(
    (cardId: string) => {
      setSnoozedIds((p) => new Set([...p, cardId]));
      setSnoozeToast({ id: cardId });
      if (snoozeTimer.current) clearTimeout(snoozeTimer.current);
      snoozeTimer.current = setTimeout(() => setSnoozeToast(null), SNOOZE_UNDO_MS);
    },
    [],
  );

  const select = useCallback(
    (id: string) => {
      setActiveId(id);
      setFocusedIdx(0);
      setVisible(PAGE_SIZE);
      try {
        localStorage.setItem("octopus:lastTheater", id);
      } catch {}
      // FR-3：进入战区即清零——该战区高优全部转已读（弱化不是消失）
      const idx = roles.findIndex((r) => r.id === id);
      const high = fixturesForTheater(idx)
        .filter((c) => c.score >= 4 && !c.failed)
        .map((c) => c.id);
      setReadIds((prev) => new Set([...prev, ...high]));
    },
    [roles],
  );

  // 冷加载：幕僚 → 停留记忆（FR-1）→ 深链（R8 落地规格）
  useEffect(() => {
    (async () => {
      const res = await fetch("/api/roles");
      const json = (await res.json()) as { roles: RoleRow[] };
      setRoles(json.roles);
      const params = new URLSearchParams(window.location.search);
      const deepTheater = params.get("theater");
      let last: string | null = null;
      try {
        last = localStorage.getItem("octopus:lastTheater");
      } catch {}
      const target =
        (deepTheater && json.roles.find((r) => r.id === deepTheater)?.id) ||
        (last && json.roles.find((r) => r.id === last)?.id) ||
        json.roles[0]?.id ||
        null;
      if (target) select(target);
      if (deepTheater && params.get("item")) highlightId.current = params.get("item");
      setLoading(false);
      if (window.location.search) window.history.replaceState({}, "", window.location.pathname);
    })();
  }, [select]);

  // AD-15 轮询通道：30s；摘要行时间戳 = 轮询面
  useEffect(() => {
    const poll = async () => {
      try {
        const res = await fetch("/api/counts");
        const json = (await res.json()) as Counts;
        setCounts(json);
        setPolledAt(json.generatedAt);
      } catch {
        /* 离线：静默重试 */
      }
    };
    void poll();
    const t = setInterval(poll, 30_000);
    return () => clearInterval(t);
  }, []);

  // 键盘模型（UX spine）：守卫先行；Esc 恒例外
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!keyGuard(e, e.target)) return;
      if (e.key === "Escape") {
        setShowCheat(false);
        return;
      }
      if (e.key === "?") {
        setShowCheat((v) => !v);
        return;
      }
      if (e.key === "u" && snoozeToast) {
        setSnoozedIds((prev) => {
          const next = new Set(prev);
          next.delete(snoozeToast.id);
          return next;
        });
        setSnoozeToast(null);
        return;
      }
      if (/^[1-9]$/.test(e.key)) {
        const role = roles.find((r) => r.hotkey === Number(e.key));
        if (role) select(role.id);
        return;
      }
      if (e.key === "ArrowDown") {
        setFocusedIdx((i) => Math.min(i + 1, Math.max(flat.length - 1, 0)));
        return;
      }
      if (e.key === "ArrowUp") {
        setFocusedIdx((i) => Math.max(i - 1, 0));
        return;
      }
      const card = flat[focusedIdx];
      if (!card) return;
      if (e.key === "s") {
        setFavorites((prev) => new Set([...prev, card.id]));
        setReadIds((prev) => new Set([...prev, card.id]));
      } else if (e.key === "Enter") {
        if (card.sources[0]) window.open(card.sources[0].url, "_blank");
        setReadIds((prev) => new Set([...prev, card.id]));
      } else if (e.key === "x") {
        snooze(card.id); // FR-2 搁置：即时生效 + 5 秒 u 撤销
      } else if (e.key === "n") {
        // FR-7 降噪直通（前半形态）：≤2 交互落降噪红线编辑区
        const role = roles[activeIdx];
        if (role) window.location.href = `/roles?edit=${role.id}&focus=noise`;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [roles, activeIdx, flat, focusedIdx, snoozeToast, select, snooze]);

  const minutesAgo = polledAt
    ? Math.max(0, Math.round((Date.now() - new Date(polledAt).getTime()) / 60_000))
    : null;
  const total = sections.highUnread.length + sections.highRead.length + sections.low.length;
  const noiseHref = roles[activeIdx] ? `/roles?edit=${roles[activeIdx].id}&focus=noise` : "/roles";

  if (loading) {
    return (
      <main className="mx-auto max-w-4xl p-6" aria-busy="true">
        <div className="mb-4 h-8 animate-pulse rounded bg-muted" />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="mb-3 h-24 animate-pulse rounded-md border bg-muted/50" />
        ))}
      </main>
    );
  }

  if (roles.length === 0) {
    return (
      <main className="mx-auto max-w-4xl p-6">
        <h1 className="text-xl font-semibold">个人情报指挥中心</h1>
        <p className="text-muted-foreground mt-2 text-sm">尚无幕僚。幕僚按你的战线并行评估情报——先建第一条战线。</p>
        <a href="/roles" className="mt-4 inline-block rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground">
          ＋ 新建第一个幕僚
        </a>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl p-6">
      {/* 顶栏：战区 Tab 行 + 摘要 + 不健康警示 */}
      <div className="bg-background sticky top-0 z-10 -mx-6 mb-4 border-b px-6 pt-4 pb-2">
        <div className="flex items-center gap-1 overflow-x-auto">
          {roles.map((r, i) => {
            const unread = fixturesForTheater(i).filter(
              (c) => c.score >= 4 && !c.failed && !readIds.has(c.id) && r.id !== activeId,
            ).length;
            return (
              <button
                key={r.id}
                onClick={() => select(r.id)}
                className={`flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm ${
                  r.id === activeId
                    ? "border-[#5AA9E6] font-medium text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {r.hotkey && <span className="text-muted-foreground text-xs">{r.hotkey}</span>}
                {r.name}
                {unread > 0 && (
                  <span aria-live="polite" className="font-mono text-xs font-semibold text-[#4CC38A]">
                    {unread}
                  </span>
                )}
              </button>
            );
          })}
          <div className="ml-auto flex items-center gap-3 text-xs">
            <a href="/roles" className="text-muted-foreground hover:text-foreground">幕僚</a>
            <a href="/sources" className="text-muted-foreground hover:text-foreground">
              信息源
              {(counts?.sourceUnhealthy ?? 0) > 0 && (
                <span className="text-destructive ml-1 font-semibold">{counts!.sourceUnhealthy}</span>
              )}
            </a>
            <button className="text-muted-foreground hover:text-foreground" onClick={() => setShowCheat((v) => !v)} aria-label="快捷键速查">?</button>
          </div>
        </div>
        <div className="text-muted-foreground mt-1 text-xs">
          {sections.highUnread.length} 条高优未读 · 共 {total} 条 · 最近更新{" "}
          {minutesAgo === null ? "—" : minutesAgo === 0 ? "刚刚" : `${minutesAgo} 分钟前`}
        </div>
      </div>

      {/* 卡片流：构成裁决（高优未读 → 高优已读弱化 → 低分折叠 → 失败尾段） */}
      <div className="space-y-3">
        {[...sections.highUnread, ...sections.highRead].map((c) => (
          <CardView
            key={c.id}
            card={c}
            muted={sections.highRead.includes(c)}
            focused={flat[focusedIdx]?.id === c.id}
            favorite={favorites.has(c.id)}
            highlight={highlightId.current === c.id}
            noiseHref={noiseHref}
            onOpen={() => {
              if (c.sources[0]) window.open(c.sources[0].url, "_blank");
              setReadIds((p) => new Set([...p, c.id]));
            }}
            onFavorite={() => {
              setFavorites((p) => new Set([...p, c.id]));
              setReadIds((p) => new Set([...p, c.id]));
            }}
            onSnooze={() => snooze(c.id)}
          />
        ))}

        {sections.low.length > 0 && (
          <div>
            <button className="text-muted-foreground text-sm underline" onClick={() => setLowOpen((v) => !v)}>
              {lowOpen ? "收起低分" : `低分（${sections.low.length} 条，默认折叠）`}
            </button>
            {lowOpen &&
              sections.low.map((c) => (
                <CardView
                  key={c.id}
                  card={c}
                  muted
                  focused={flat[focusedIdx]?.id === c.id}
                  favorite={favorites.has(c.id)}
                  highlight={false}
                  noiseHref={noiseHref}
                  onOpen={() => c.sources[0] && window.open(c.sources[0].url, "_blank")}
                  onFavorite={() => setFavorites((p) => new Set([...p, c.id]))}
                  onSnooze={() => snooze(c.id)}
                />
              ))}
          </div>
        )}

        {sections.failed.length > 0 && (
          <div className="rounded-md border border-dashed p-3">
            <div className="text-muted-foreground mb-2 text-sm">评估失败 · 待处理（不参与角标）</div>
            {sections.failed.map((c) => (
              <div key={c.id} className="text-muted-foreground flex items-center justify-between py-1 text-sm">
                <span className="truncate">{c.title}</span>
                <span className="text-xs">已重试一次 · 手动重评属后半</span>
              </div>
            ))}
          </div>
        )}

        {flat.length > visible && (
          <Button variant="outline" className="w-full" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
            加载更多
          </Button>
        )}
        {total === 0 && sections.failed.length === 0 && (
          <p className="text-muted-foreground text-sm">该战区暂无情报。</p>
        )}
      </div>

      {/* 搁置 toast：5 秒 u 撤销 */}
      {snoozeToast && (
        <div className="fixed bottom-6 left-1/2 z-20 -translate-x-1/2 rounded-md border bg-background px-4 py-2 text-sm shadow">
          已搁置。{" "}
          <button
            className="underline"
            onClick={() => {
              setSnoozedIds((p) => {
                const n = new Set(p);
                n.delete(snoozeToast.id);
                return n;
              });
              setSnoozeToast(null);
            }}
          >
            撤销（u）
          </button>
        </div>
      )}

      {/* `?` 速查 */}
      {showCheat && (
        <div className="fixed right-6 bottom-6 z-20 rounded-md border bg-background p-4 text-sm shadow">
          <div className="mb-2 font-medium">快捷键</div>
          <ul className="text-muted-foreground space-y-1 text-xs">
            <li>1~9 切换战区 · ↑↓ 卡片焦点</li>
            <li>s 收藏 · Enter 原文 · x 搁置 · n 降噪</li>
            <li>u 撤销搁置（5 秒内） · ? 速查 · Esc 关闭</li>
          </ul>
        </div>
      )}
    </main>
  );
}

function CardView(props: {
  card: DeckCard;
  muted: boolean;
  focused: boolean;
  favorite: boolean;
  highlight: boolean;
  noiseHref: string;
  onOpen: () => void;
  onFavorite: () => void;
  onSnooze: () => void;
}) {
  const { card, muted, focused, favorite, highlight } = props;
  return (
    <article
      className={`group rounded-md border p-4 ${muted ? "opacity-60" : ""} ${
        focused ? "border-[#5AA9E6] ring-1 ring-[#5AA9E6]" : ""
      } ${highlight ? "animate-pulse border-[#4CC38A]" : ""}`}
    >
      <div className="flex items-start gap-3">
        <span
          className={`mt-0.5 rounded px-1.5 py-0.5 font-mono text-xs font-semibold ${
            card.score >= 4
              ? "bg-[#4CC38A]/15 text-[#4CC38A]"
              : "bg-muted text-muted-foreground"
          }`}
        >
          {card.score}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-medium">{card.title}</h2>
          {card.actionNote && <p className="text-muted-foreground mt-1 text-sm">{card.actionNote}</p>}
          <div className="mt-2 flex items-center gap-2 text-xs">
            {card.sources.map((s) => (
              <a
                key={s.url}
                href={s.url}
                target="_blank"
                rel="noreferrer"
                className="text-muted-foreground rounded border px-1.5 py-0.5 hover:text-foreground"
              >
                {s.label}
              </a>
            ))}
            <span className="text-muted-foreground">
              {new Date(card.publishedAt).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}
            </span>
            {favorite && <Badge variant="outline">已收藏</Badge>}
          </div>
          {/* 四操作：hover 显露、键盘恒可达（焦点环内 opacity-100） */}
          <div className="mt-2 flex gap-2 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
            <Button variant="ghost" size="sm" onClick={props.onFavorite} aria-keyshortcuts="s">收藏（s）</Button>
            <Button variant="ghost" size="sm" onClick={props.onOpen} aria-keyshortcuts="Enter">原文（Enter）</Button>
            <Button variant="ghost" size="sm" onClick={props.onSnooze} aria-keyshortcuts="x">搁置（x）</Button>
            <a href={props.noiseHref} aria-keyshortcuts="n" className="inline-flex h-8 items-center rounded-md px-3 text-sm hover:bg-accent">
              降噪（n）
            </a>
          </div>
        </div>
      </div>
    </article>
  );
}
