"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { keyGuard, orderCards, type DeckCard } from "@/modules/command/flow";

/**
 * 指挥台（epic-4 后半：真数据）。数据面 = /api/cards（真评估）+ /api/state（落库）+ /api/counts（AD-15）。
 * 行为规格来自 UX spine；fixtures 已删除。
 */
interface RoleRow {
  id: string;
  name: string;
  hotkey: number | null;
  quickActions: string[] | null;
}
interface Counts {
  theaters: Record<string, { highUnread: number }>;
  sourceUnhealthy: number;
  budgetPaused: boolean;
  diskLow?: boolean;
  generatedAt: string;
}
interface CardRow {
  id: string;
  title: string;
  score: number | null;
  actionNote: string | null;
  sources: Array<{ label: string; url: string }>;
  publishedAt: string | null;
  state: "scored" | "failed" | "pending";
  disposition: "read" | "snoozed" | null;
  favorite: boolean;
}

const PAGE_SIZE = 10;
const SNOOZE_UNDO_MS = 5000;

export default function CommandDeck() {
  const [loading, setLoading] = useState(true);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [cardsByRole, setCardsByRole] = useState<Record<string, CardRow[]>>({});
  const [threshold, setThreshold] = useState(4); // 战区高优阈值（epic-11，全局默认 4）
  const [qaState, setQaState] = useState<Record<string, { result?: string; loading?: boolean }>>({}); // epic-14：key=`${itemId}::${action}`
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const [snoozedIds, setSnoozedIds] = useState<Set<string>>(new Set());
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [snoozeToast, setSnoozeToast] = useState<{ id: string } | null>(null);
  const [focusedIdx, setFocusedIdx] = useState(0);
  const [lowOpen, setLowOpen] = useState(false);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [showCheat, setShowCheat] = useState(false);
  const [counts, setCounts] = useState<Counts | null>(null);
  const highlightId = useRef<string | null>(null);
  const snoozeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeIdx = roles.findIndex((r) => r.id === activeId);

  const fetchCards = useCallback(async (roleId: string) => {
    const res = await fetch(`/api/cards?roleId=${roleId}`);
    const json = (await res.json()) as { cards: CardRow[]; threshold: number };
    setCardsByRole((prev) => ({ ...prev, [roleId]: json.cards }));
    setThreshold(json.threshold ?? 4);
    // 服务端状态 → 本地视图态
    setReadIds((prev) => {
      const next = new Set(prev);
      for (const c of json.cards) if (c.disposition === "read") next.add(c.id);
      return next;
    });
    setSnoozedIds((prev) => {
      const next = new Set(prev);
      for (const c of json.cards) if (c.disposition === "snoozed") next.add(c.id);
      return next;
    });
    setFavorites((prev) => {
      const next = new Set(prev);
      for (const c of json.cards) if (c.favorite) next.add(c.id);
      return next;
    });
  }, []);

  const select = useCallback(
    (id: string) => {
      setActiveId(id);
      setFocusedIdx(0);
      setVisible(PAGE_SIZE);
      try {
        localStorage.setItem("octopus:lastTheater", id);
      } catch {}
      void fetchCards(id);
      // FR-3：进入战区即清零——高优未读批量转已读（落库）
      const rows = cardsByRole[id] ?? [];
      const unread = rows.filter((c) => c.state === "scored" && (c.score ?? 0) >= threshold && !readIds.has(c.id));
      if (unread.length > 0) {
        setReadIds((prev) => new Set([...prev, ...unread.map((c) => c.id)]));
        for (const c of unread) {
          void fetch("/api/state", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ itemId: c.id, roleId: id, action: "read" }),
          });
        }
      }
    },
    [cardsByRole, readIds, fetchCards],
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // FR-25：推送订阅（VAPID 已配置时注册 SW；无 key 端点 503，静默跳过）
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/push/public-key");
        if (!res.ok) return;
        const { publicKey } = (await res.json()) as { publicKey: string };
        const reg = await navigator.serviceWorker.register("/sw.js");
        const existing = await reg.pushManager.getSubscription();
        const sub =
          existing ??
          (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey }));
        await fetch("/api/push/subscribe", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(sub.toJSON()),
        });
      } catch {
        /* 订阅失败不阻塞指挥台 */
      }
    })();
  }, []);

  // AD-15 轮询：counts 30s；顺带刷新当前战区卡片
  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/counts");
      const json = (await res.json()) as Counts;
      setCounts(json);
      if (activeId) void fetchCards(activeId);
    } catch {
      /* 离线静默重试 */
    }
  }, [activeId, fetchCards]);

  useEffect(() => {
    void refresh();
    const t = setInterval(refresh, 30_000);
    return () => clearInterval(t);
  }, [refresh]);

  const cards: DeckCard[] = useMemo(() => {
    const rows = cardsByRole[activeId ?? ""] ?? [];
    return rows.map((c) => ({
      id: c.id,
      score: c.score ?? 0,
      title: c.title,
      actionNote: c.actionNote ?? "",
      sources: c.sources,
      publishedAt: c.publishedAt ?? "",
      failed: c.state !== "scored", // failed + 待评估 → 待处理段
    }));
  }, [cardsByRole, activeId]);
  const cardRows = useMemo(() => cardsByRole[activeId ?? ""] ?? [], [cardsByRole, activeId]);
  const sections = useMemo(
    () => orderCards(cards, { readIds, snoozedIds, threshold }),
    [cards, readIds, snoozedIds, threshold],
  );
  const flat = useMemo(
    () => [...sections.highUnread, ...sections.highRead, ...(lowOpen ? sections.low : []), ...sections.failed],
    [sections, lowOpen],
  );

  const post = useCallback(async (itemId: string, action: string) => {
    if (!activeId) return;
    await fetch("/api/state", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ itemId, roleId: activeId, action }),
    });
  }, [activeId]);

  const runQuickAction = useCallback(
    async (itemId: string, action: string) => {
      const key = `${itemId}::${action}`;
      if (!activeId || qaState[key]?.result || qaState[key]?.loading) return;
      setQaState((prev) => ({ ...prev, [key]: { loading: true } }));
      const res = await fetch("/api/quick-action", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ itemId, roleId: activeId, action }),
      });
      const json = (await res.json()) as { result?: string; error?: string };
      setQaState((prev) => ({ ...prev, [key]: { result: json.result ?? `执行失败：${json.error ?? res.status}` } }));
    },
    [activeId, qaState],
  );

  const saveQaNote = useCallback(
    async (itemId: string, note: string) => {
      if (!favorites.has(itemId)) {
        await post(itemId, "favorite");
        setFavorites((prev) => new Set([...prev, itemId]));
      }
      await fetch("/api/favorites", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ itemId, note }),
      });
    },
    [favorites, post],
  );

  const snooze = useCallback(
    (cardId: string) => {
      setSnoozedIds((p) => new Set([...p, cardId]));
      setSnoozeToast({ id: cardId });
      if (snoozeTimer.current) clearTimeout(snoozeTimer.current);
      snoozeTimer.current = setTimeout(() => setSnoozeToast(null), SNOOZE_UNDO_MS);
      void post(cardId, "snooze");
    },
    [post],
  );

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
        void post(snoozeToast.id, "unsnooze");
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
        void post(card.id, "favorite");
        void post(card.id, "read");
      } else if (e.key === "Enter") {
        if (card.sources[0] && card.sources[0].url !== "#") window.open(card.sources[0].url, "_blank");
        setReadIds((prev) => new Set([...prev, card.id]));
        void post(card.id, "read");
      } else if (e.key === "x") {
        snooze(card.id); // FR-2：即时生效 + 5 秒 u 撤销
      } else if (e.key === "n") {
        const role = roles[activeIdx];
        if (role) window.location.href = `/roles?edit=${role.id}&focus=noise`;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [roles, activeIdx, flat, focusedIdx, snoozeToast, select, snooze, post]);

  const minutesAgo = counts
    ? Math.max(0, Math.round((Date.now() - new Date(counts.generatedAt).getTime()) / 60_000))
    : null;
  const total = sections.highUnread.length + sections.highRead.length + sections.low.length;
  const noiseHref = roles[activeIdx] ? `/roles?edit=${roles[activeIdx].id}&focus=noise` : "/roles";
  const rowOf = (id: string) => cardRows.find((c) => c.id === id);

  if (loading) {
    return (
      <main className="mx-auto max-w-4xl p-4 md:p-6" aria-busy="true">
        <div className="mb-4 h-8 animate-pulse rounded bg-muted" />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="mb-3 h-24 animate-pulse rounded-md border bg-muted/50" />
        ))}
      </main>
    );
  }

  if (roles.length === 0) {
    return (
      <main className="mx-auto max-w-4xl p-4 md:p-6">
        <h1 className="text-xl font-semibold">个人情报指挥中心</h1>
        <p className="text-muted-foreground mt-2 text-sm">尚无幕僚。幕僚按你的战线并行评估情报——先建第一条战线。</p>
        <a href="/roles" className="mt-4 inline-block rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground">
          ＋ 新建第一个幕僚
        </a>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl p-4 md:p-6">
      {/* 顶栏：战区 Tab 行 + 摘要 + 警示 */}
      <div className="bg-background sticky top-0 z-10 -mx-6 mb-4 border-b px-6 pt-4 pb-2">
        <div className="flex items-center gap-1 overflow-x-auto">
          {roles.map((r) => {
            const unread = r.id === activeId ? 0 : (counts?.theaters[r.id]?.highUnread ?? 0);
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
            <a href="/favorites" className="text-muted-foreground hover:text-foreground">灵感库</a>
            <a href="/settings" className="text-muted-foreground hover:text-foreground">设置</a>
            <button className="text-muted-foreground hover:text-foreground" onClick={() => setShowCheat((v) => !v)} aria-label="快捷键速查">?</button>
          </div>
        </div>
        <div className="mt-1 flex items-center gap-3 text-xs">
          <span className="text-muted-foreground">
            {sections.highUnread.length} 条高优未读 · 共 {total} 条 · 最近更新{" "}
            {minutesAgo === null ? "—" : minutesAgo === 0 ? "刚刚" : `${minutesAgo} 分钟前`}
          </span>
          {counts?.budgetPaused && (
            <span className="font-medium text-[#E5B567]">评估暂停：日预算触顶，次日 00:00 自动恢复</span>
          )}
          {counts?.diskLow && (
            <span className="font-medium text-destructive">磁盘水位低：数据库所在卷可用空间不足 2GB，请清理后重启栈</span>
          )}
        </div>
      </div>

      {/* 卡片流：构成裁决 */}
      <div className="space-y-3">
        {[...sections.highUnread, ...sections.highRead].map((c) => (
          <CardView
            key={c.id}
            card={c}
            row={rowOf(c.id)}
            muted={sections.highRead.includes(c)}
            focused={flat[focusedIdx]?.id === c.id}
            favorite={favorites.has(c.id)}
            highlight={highlightId.current === c.id}
            threshold={threshold}
            quickActions={(roles.find((r) => r.id === activeId)?.quickActions as string[] | null) ?? []}
            roleId={activeId ?? ""}
            qa={qaState}
            onQuickAction={runQuickAction}
            onSaveQaNote={saveQaNote}
            noiseHref={noiseHref}
            onOpen={() => {
              const url = rowOf(c.id)?.sources.find((s) => s.url !== "#")?.url;
              if (url) window.open(url, "_blank");
              setReadIds((p) => new Set([...p, c.id]));
              void post(c.id, "read");
            }}
            onFavorite={() => {
              setFavorites((p) => new Set([...p, c.id]));
              setReadIds((p) => new Set([...p, c.id]));
              void post(c.id, "favorite");
              void post(c.id, "read");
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
                  row={rowOf(c.id)}
                  muted
                  focused={flat[focusedIdx]?.id === c.id}
                  favorite={favorites.has(c.id)}
                  highlight={false}
                  threshold={threshold}
                  quickActions={(roles.find((r) => r.id === activeId)?.quickActions as string[] | null) ?? []}
                  roleId={activeId ?? ""}
                  qa={qaState}
                  onQuickAction={runQuickAction}
                  onSaveQaNote={saveQaNote}
                  noiseHref={noiseHref}
                  onOpen={() => {
                    const url = rowOf(c.id)?.sources.find((s) => s.url !== "#")?.url;
                    if (url) window.open(url, "_blank");
                  }}
                  onFavorite={() => {
                    setFavorites((p) => new Set([...p, c.id]));
                    void post(c.id, "favorite");
                  }}
                  onSnooze={() => snooze(c.id)}
                />
              ))}
          </div>
        )}

        {sections.failed.length > 0 && (
          <div className="rounded-md border border-dashed p-3">
            <div className="text-muted-foreground mb-2 text-sm">待处理（评估失败或评估中，不参与角标）</div>
            {sections.failed.map((c) => (
              <div key={c.id} className="text-muted-foreground flex items-center justify-between py-1 text-sm">
                <span className="truncate">{c.title}</span>
                <span className="flex items-center gap-2 text-xs">
                  {rowOf(c.id)?.state === "failed" ? "已重试一次" : "待评估"}
                  <button
                    className="underline"
                    onClick={() => {
                      void fetch("/api/re-evaluate", {
                        method: "POST",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({ itemId: c.id, roleId: activeId }),
                      });
                    }}
                  >
                    手动重评
                  </button>
                </span>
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
          <p className="text-muted-foreground text-sm">该战区暂无情报。新建幕僚后可用「重新评估过去 24 小时」回溯。</p>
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
              void post(snoozeToast.id, "unsnooze");
            }}
          >
            撤销（u）
          </button>
        </div>
      )}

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
  row?: CardRow;
  muted: boolean;
  focused: boolean;
  favorite: boolean;
  highlight: boolean;
  threshold: number;
  quickActions: string[];
  roleId: string;
  qa: Record<string, { result?: string; loading?: boolean }>;
  onQuickAction: (itemId: string, action: string) => void;
  onSaveQaNote: (itemId: string, note: string) => void;
  noiseHref: string;
  onOpen: () => void;
  onFavorite: () => void;
  onSnooze: () => void;
}) {
  const { card, row, muted, focused, favorite, highlight, threshold, quickActions, roleId, qa, onQuickAction, onSaveQaNote } = props;
  return (
    <article
      className={`group rounded-md border p-4 ${muted ? "opacity-60" : ""} ${
        focused ? "border-[#5AA9E6] ring-1 ring-[#5AA9E6]" : ""
      } ${highlight ? "animate-pulse border-[#4CC38A]" : ""}`}
    >
      <div className="flex items-start gap-3">
        {card.failed ? (
          <span className="bg-muted text-muted-foreground mt-0.5 rounded px-1.5 py-0.5 font-mono text-xs">…</span>
        ) : (
          <span
            className={`mt-0.5 rounded px-1.5 py-0.5 font-mono text-xs font-semibold ${
              (card.score ?? 0) >= threshold ? "bg-[#4CC38A]/15 text-[#4CC38A]" : "bg-muted text-muted-foreground"
            }`}
          >
            {card.score}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-medium">{card.title}</h2>
          {row?.actionNote && <p className="text-muted-foreground mt-1 text-sm">{row.actionNote}</p>}
          <div className="mt-2 flex items-center gap-2 text-xs">
            {row?.sources.map((s) => (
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
            {card.publishedAt && (
              <span className="text-muted-foreground">
                {new Date(card.publishedAt).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}
              </span>
            )}
            {favorite && <Badge variant="outline">已收藏</Badge>}
          </div>
          {!card.failed && quickActions.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {quickActions.map((qa_name) => {
                const key = `${card.id}::${qa_name}`;
                const st = qa[key];
                return (
                  <button
                    key={qa_name}
                    className="rounded border px-1.5 py-0.5 text-xs hover:bg-accent disabled:opacity-50"
                    disabled={st?.loading}
                    onClick={() => onQuickAction(card.id, qa_name)}
                  >
                    {st?.loading ? "执行中…" : qa_name}
                  </button>
                );
              })}
            </div>
          )}
          {!card.failed &&
            (quickActions as string[]).map((qa_name) => {
              const st = qa[`${card.id}::${qa_name}`];
              if (!st?.result) return null;
              return (
                <div key={qa_name} className="mt-2 rounded-md border bg-muted/40 p-2 text-xs">
                  <div className="mb-1 flex items-center justify-between">
                    <span className="font-medium">{qa_name} · 结果</span>
                    <button
                      className="rounded border px-1.5 py-0.5 hover:bg-accent"
                      onClick={() => onSaveQaNote(card.id, st.result ?? "")}
                    >
                      存为收藏备注
                    </button>
                  </div>
                  <p className="whitespace-pre-wrap">{st.result}</p>
                </div>
              );
            })}
          {!card.failed && (
            <div className="mt-2 flex gap-2 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
              <Button variant="ghost" size="sm" onClick={props.onFavorite} aria-keyshortcuts="s">收藏（s）</Button>
              <Button variant="ghost" size="sm" onClick={props.onOpen} aria-keyshortcuts="Enter">原文（Enter）</Button>
              <Button variant="ghost" size="sm" onClick={props.onSnooze} aria-keyshortcuts="x">搁置（x）</Button>
              <a href={props.noiseHref} aria-keyshortcuts="n" className="inline-flex h-8 items-center rounded-md px-3 text-sm hover:bg-accent">
                降噪（n）
              </a>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
