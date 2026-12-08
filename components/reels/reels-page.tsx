"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Plus, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAccount, ACCOUNT_LABEL } from "@/components/account-context";
import { useToast } from "@/components/ui/toast";
import { ReelCard } from "@/components/reels/reel-card";
import { ReelViewer, type ReelActions } from "@/components/reels/reel-viewer";
import { ReelEditor } from "@/components/reels/reel-editor";
import { deleteCardAction, duplicateCardAction, setReelPublishedAction, setReelStateAction, toggleCardHiddenAction, toggleCardPinnedAction } from "@/lib/supabase/card-actions";
import { isNewReel, READY_STATUS_SLUG, reelState, sortReels, TRIAL_STATUS_SLUG, type ReelState } from "@/lib/reels";
import { plural } from "@/lib/carousels";
import type { CardTypeRow, ContentCard, PlanMetadataCatalogs, StatusRow } from "@/lib/types";

type Tab = "all" | "new" | ReelState;
type PublishFilter = "any" | "no" | "yes";

const TABS: Array<{ value: Tab; label: string }> = [
  { value: "all", label: "Все" },
  { value: "new", label: "Новые" },
  { value: "ready", label: "Готовы" },
  { value: "trial", label: "Пробный режим" },
  { value: "trash", label: "Корзина" }
];

const PUBLISH: Array<{ value: PublishFilter; label: string }> = [
  { value: "no", label: "Не опубликованы" },
  { value: "yes", label: "Опубликованы" }
];

type Counts = Record<Tab, number>;
type TileDef = {
  key: string;
  label: string;
  background: string;
  dark?: boolean;
  value: (counts: Counts, published: number) => number;
  hint: (counts: Counts, published: number) => string;
  isActive: (tab: Tab, publish: PublishFilter) => boolean;
  apply: (active: boolean, setTab: (tab: Tab) => void, setPublish: (value: PublishFilter) => void) => void;
};

// Big count tiles on top; a tap filters the list, a second tap clears it.
const TILES: TileDef[] = [
  {
    key: "new",
    label: "Новые за неделю",
    background: "var(--tile-dark)",
    dark: true,
    value: (c) => c.new,
    hint: () => "идут первыми",
    isActive: (tab) => tab === "new",
    apply: (active, setTab, setPublish) => { setTab(active ? "all" : "new"); setPublish("any"); }
  },
  {
    key: "ready",
    label: "Готовы к публикации",
    background: "var(--tile-green)",
    value: (c) => c.ready,
    hint: () => "роликов",
    isActive: (tab) => tab === "ready",
    apply: (active, setTab, setPublish) => { setTab(active ? "all" : "ready"); setPublish("any"); }
  },
  {
    key: "trial",
    label: "Пробный режим",
    background: "var(--tile-peach)",
    value: (c) => c.trial,
    hint: () => "роликов",
    isActive: (tab) => tab === "trial",
    apply: (active, setTab, setPublish) => { setTab(active ? "all" : "trial"); setPublish("any"); }
  },
  {
    key: "published",
    label: "Опубликовано",
    background: "var(--tile-sky)",
    value: (_c, p) => p,
    hint: (c, p) => `из ${c.all}`,
    isActive: (tab, publish) => tab === "all" && publish === "yes",
    apply: (active, setTab, setPublish) => { setTab("all"); setPublish(active ? "any" : "yes"); }
  }
];

const WEEKDAYS = ["Воскресенье", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"];
const MONTHS_GEN = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

function formData(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

export function ReelsPage({
  cards,
  statuses,
  types,
  catalogs,
  editable,
  preview
}: {
  cards: ContentCard[];
  statuses: StatusRow[];
  types: CardTypeRow[];
  catalogs?: PlanMetadataCatalogs;
  editable: boolean;
  preview: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const { account } = useAccount();

  const [items, setItems] = useState(cards);
  useEffect(() => setItems(cards), [cards]);

  const [tab, setTab] = useState<Tab>("all");
  const [publish, setPublish] = useState<PublishFilter>("any");
  const [typeId, setTypeId] = useState("");
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ card: ContentCard | null } | null>(null);
  const [now] = useState(() => Date.now());

  const statusById = useMemo(() => new Map(statuses.map((status) => [status.id, status])), [statuses]);
  const typeById = useMemo(() => new Map(types.map((type) => [type.id, type])), [types]);
  const stateOf = useCallback((card: ContentCard) => reelState(card, statusById), [statusById]);

  const scoped = useMemo(() => items.filter((card) => (card.project_key || "main") === account && (editable || !card.is_hidden)), [items, account, editable]);

  const todayLabel = useMemo(() => {
    const d = new Date(now);
    return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTHS_GEN[d.getMonth()]}`;
  }, [now]);

  const publishedCount = useMemo(() => scoped.filter((card) => card.published_at && stateOf(card) !== "trash").length, [scoped, stateOf]);

  const counts = useMemo(() => {
    const result: Record<Tab, number> = { all: 0, new: 0, ready: 0, trial: 0, trash: 0 };
    for (const card of scoped) {
      const state = stateOf(card);
      result[state] += 1;
      if (state !== "trash") {
        result.all += 1;
        if (isNewReel(card, now)) result.new += 1;
      }
    }
    return result;
  }, [scoped, stateOf, now]);

  const usedTypes = useMemo(() => {
    const ids = new Set(scoped.map((card) => card.type_id));
    return types.filter((type) => ids.has(type.id));
  }, [scoped, types]);

  const visible = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    const filtered = scoped.filter((card) => {
      const state = stateOf(card);
      if (tab === "trash" ? state !== "trash" : state === "trash") return false;
      if (tab === "new" && !isNewReel(card, now)) return false;
      if ((tab === "ready" || tab === "trial") && state !== tab) return false;
      if (publish === "yes" && !card.published_at) return false;
      if (publish === "no" && card.published_at) return false;
      if (typeId && card.type_id !== typeId) return false;
      if (q && ![card.title, card.project_name, card.room_zone, card.notes].filter(Boolean).join(" ").toLowerCase().includes(q)) return false;
      return true;
    });
    return sortReels(filtered, now);
  }, [scoped, stateOf, tab, publish, typeId, deferredQuery, now]);

  /* ---------- Changes: shown at once, rolled back if the server says no ---------- */

  const patch = useCallback((id: string, change: Partial<ContentCard>) => {
    setItems((prev) => prev.map((card) => (card.id === id ? { ...card, ...change } : card)));
  }, []);

  const run = useCallback(
    async (card: ContentCard, change: Partial<ContentCard>, action: () => Promise<{ ok: boolean; message: string }>, success?: string) => {
      patch(card.id, change);
      const result = await action();
      if (result.ok) {
        if (success) toast.push({ title: success });
        return true;
      }
      if (preview) {
        toast.push({ title: "Локальный просмотр", description: "Изменение видно только у тебя и не сохраняется." });
        return false;
      }
      patch(card.id, card);
      toast.push({ title: "Не получилось", description: result.message });
      return false;
    },
    [patch, preview, toast]
  );

  const togglePublished = useCallback(
    (card: ContentCard) => {
      const next = !card.published_at;
      run(card, { published_at: next ? new Date().toISOString() : null }, () => setReelPublishedAction(card.id, next), next ? "Отмечено: опубликован" : "Отметка снята");
    },
    [run]
  );

  const setState = useCallback(
    (card: ContentCard, state: ReelState) => {
      if (stateOf(card) === state) return;
      const nowIso = new Date().toISOString();
      const change: Partial<ContentCard> =
        state === "trash"
          ? { is_archived: true, archived_at: nowIso, archived_from_status_id: card.status_id }
          : {
              is_archived: false,
              archived_at: null,
              archived_from_status_id: null,
              status_changed_at: nowIso,
              status_id: statuses.find((status) => status.slug === (state === "trial" ? TRIAL_STATUS_SLUG : READY_STATUS_SLUG))?.id ?? card.status_id
            };
      run(card, change, () => setReelStateAction(card.id, state), state === "trash" ? "Перенесено в корзину" : state === "trial" ? "Теперь в «Пробном режиме»" : "Теперь «Готов к публикации»");
    },
    [run, stateOf, statuses]
  );

  const actions: ReelActions = useMemo(
    () => ({
      togglePublished,
      setState,
      edit: (card) => {
        setOpenId(null);
        setEditing({ card });
      },
      togglePinned: (card) => run(card, { is_pinned: !card.is_pinned }, () => toggleCardPinnedAction(formData({ id: card.id, is_pinned: String(card.is_pinned) }))),
      toggleHidden: (card) => run(card, { is_hidden: !card.is_hidden }, () => toggleCardHiddenAction(formData({ id: card.id, is_hidden: String(card.is_hidden) }))),
      duplicate: async (card) => {
        const result = await duplicateCardAction(formData({ id: card.id }));
        toast.push({ title: result.ok ? "Копия создана" : "Не получилось", description: result.ok ? undefined : result.message });
        if (result.ok) router.refresh();
      },
      remove: async (card) => {
        setOpenId(null);
        const result = await deleteCardAction(formData({ id: card.id }));
        if (result.ok) setItems((prev) => prev.filter((item) => item.id !== card.id));
        toast.push({ title: result.ok ? "Удалено" : "Не получилось", description: result.ok ? undefined : result.message });
      },
      copy: (text, label) => {
        navigator.clipboard?.writeText(text).then(
          () => toast.push({ title: label }),
          () => toast.push({ title: "Не получилось скопировать" })
        );
      }
    }),
    [togglePublished, setState, run, router, toast]
  );

  const openCard = useCallback((card: ContentCard) => setOpenId(card.id), []);
  const opened = openId ? items.find((card) => card.id === openId) ?? null : null;
  const filtersOn = tab !== "all" || publish !== "any" || typeId || query;

  return (
    <main className="page-shell pb-16 pt-5 sm:pt-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="eyebrow">{todayLabel}</div>
          <h1 className="display mt-2 text-[44px] sm:text-[60px]">
            Рилс <span className="text-[var(--ink-faint)]">{ACCOUNT_LABEL[account]}</span>
          </h1>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <label className="relative flex-1 sm:w-72 sm:flex-none">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-faint)]" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск" className="field rounded-full bg-white/80 pl-11" type="search" />
          </label>
          {editable ? (
            <button type="button" onClick={() => setEditing({ card: null })} className="inline-flex h-[46px] shrink-0 items-center gap-2 rounded-full bg-[var(--ink)] px-5 text-[14px] font-medium text-white active:scale-[0.98]">
              <Plus className="h-5 w-5" /> <span className="hidden sm:inline">Добавить ролик</span>
            </button>
          ) : null}
        </div>
      </header>

      <section className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {TILES.map((tile) => {
          const active = tile.isActive(tab, publish);
          return (
            <button
              key={tile.key}
              type="button"
              onClick={() => tile.apply(active, setTab, setPublish)}
              className={cn("tile relative flex min-h-[112px] flex-col justify-between p-4 text-left transition sm:min-h-[150px] sm:p-5", active && "ring-2 ring-[var(--ink)] ring-offset-2 ring-offset-[var(--bg)]")}
              style={{ background: tile.background, color: tile.dark ? "#fff" : "var(--ink)" }}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-[13px] font-medium sm:text-[14px]" style={{ opacity: tile.dark ? 0.75 : 0.7 }}>
                  {tile.label}
                </span>
                <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-full sm:h-9 sm:w-9", tile.dark ? "bg-white/10" : "bg-white/70")}>
                  <ArrowUpRight className="h-4 w-4" />
                </span>
              </div>
              <div className="flex items-end gap-2">
                <span className="num text-[38px] leading-none sm:text-[56px]">{tile.value(counts, publishedCount)}</span>
                <span className="mb-1 truncate text-[12px] sm:text-[13px]" style={{ opacity: tile.dark ? 0.6 : 0.55 }}>
                  {tile.hint(counts, publishedCount)}
                </span>
              </div>
            </button>
          );
        })}
      </section>

      <div className="sticky top-0 z-30 -mx-4 mt-5 bg-[rgba(236,238,240,.88)] px-4 py-3 sm:-mx-6 sm:px-6 md:top-[76px] lg:-mx-10 lg:px-10">
        <div className="no-scrollbar -mx-1 flex items-center gap-2 overflow-x-auto px-1">
          {TABS.map((item) => (
            <button key={item.value} type="button" className="chip" data-active={tab === item.value} onClick={() => setTab(item.value)}>
              {item.label}
              <span className="chip-count">{counts[item.value]}</span>
            </button>
          ))}
          <span className="mx-1 h-6 w-px shrink-0 bg-[var(--hair-strong)]" />
          {PUBLISH.map((item) => (
            <button key={item.value} type="button" className="chip" data-active={publish === item.value && item.value !== "any"} onClick={() => setPublish(publish === item.value ? "any" : item.value)}>
              {item.label}
            </button>
          ))}
          {usedTypes.length > 1 ? (
            <select value={typeId} onChange={(event) => setTypeId(event.target.value)} className="chip shrink-0 appearance-none pr-4">
              <option value="">Все форматы</option>
              {usedTypes.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.title}
                </option>
              ))}
            </select>
          ) : null}
          {filtersOn ? (
            <button
              type="button"
              onClick={() => {
                setTab("all");
                setPublish("any");
                setTypeId("");
                setQuery("");
              }}
              className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full px-3 text-[13px] font-medium text-[var(--ink-soft)] hover:text-[var(--ink)]"
            >
              <X className="h-3.5 w-3.5" /> Сбросить
            </button>
          ) : null}
        </div>
      </div>

      {visible.length ? (
        <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
          {visible.map((card) => (
            <ReelCard key={card.id} card={card} state={stateOf(card)} isNew={isNewReel(card, now)} editable={editable} onOpen={openCard} onTogglePublished={togglePublished} />
          ))}
        </div>
      ) : (
        <div className="mt-16 text-center">
          <div className="display text-[32px]">Здесь пока пусто</div>
          <p className="mt-2 text-[14px] text-[var(--ink-soft)]">{filtersOn ? "Под эти фильтры ничего не подходит." : "Роликов в этом аккаунте ещё нет."}</p>
        </div>
      )}

      {opened ? (
        <ReelViewer card={opened} state={stateOf(opened)} type={typeById.get(opened.type_id)} editable={editable} onClose={() => setOpenId(null)} actions={actions} />
      ) : null}

      {editable && editing ? (
        <ReelEditor
          key={editing.card?.id || "new"}
          open
          card={editing.card}
          account={account}
          statuses={statuses}
          types={types}
          catalogs={catalogs ?? { projects: [], rooms: [], categories: [] }}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            router.refresh();
          }}
        />
      ) : null}
    </main>
  );
}
