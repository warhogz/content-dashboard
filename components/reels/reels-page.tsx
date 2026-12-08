"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Search, X } from "lucide-react";
import { useAccount, ACCOUNT_LABEL } from "@/components/account-context";
import { Button } from "@/components/ui/button";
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
  { value: "any", label: "Все" },
  { value: "no", label: "Не опубликованы" },
  { value: "yes", label: "Опубликованы" }
];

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
  const total = counts.all;
  const filtersOn = tab !== "all" || publish !== "any" || typeId || query;

  return (
    <main className="page-shell pb-16 pt-6 sm:pt-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="eyebrow">{ACCOUNT_LABEL[account]} · контент</div>
          <h1 className="display mt-1 text-[44px] sm:text-[56px]">Рилс</h1>
          <p className="mt-1 text-[14px] text-[var(--ink-soft)]">
            {total} {plural(total, "ролик", "ролика", "роликов")}
            {counts.trial ? ` · ${counts.trial} в пробном режиме` : ""}
            {counts.new ? ` · ${counts.new} ${plural(counts.new, "новый", "новых", "новых")}` : ""}
          </p>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <label className="relative flex-1 sm:w-72 sm:flex-none">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-faint)]" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск по названию или проекту" className="field pl-10" type="search" />
          </label>
          {editable ? (
            <Button size="lg" onClick={() => setEditing({ card: null })} className="h-11">
              <Plus className="h-5 w-5" /> <span className="hidden sm:inline">Ролик</span>
            </Button>
          ) : null}
        </div>
      </header>

      <div className="sticky top-14 z-30 -mx-4 mt-5 border-b border-[var(--hair)] bg-[rgba(244,240,234,.92)] px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6 md:top-16 lg:-mx-10 lg:px-10">
        <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1">
          {TABS.map((item) => (
            <button key={item.value} type="button" className="chip" data-active={tab === item.value} onClick={() => setTab(item.value)}>
              {item.value === "new" && counts.new ? <span className="h-1.5 w-1.5 rounded-full bg-[var(--burgundy)]" /> : null}
              {item.label}
              <span className="chip-count">{counts[item.value]}</span>
            </button>
          ))}
        </div>
        <div className="no-scrollbar -mx-1 mt-2 flex items-center gap-2 overflow-x-auto px-1">
          <div className="inline-flex shrink-0 rounded-full bg-[rgba(29,30,32,.05)] p-[3px]">
            {PUBLISH.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setPublish(item.value)}
                className="h-8 whitespace-nowrap rounded-full px-3 text-[13px] font-bold transition"
                style={{ background: publish === item.value ? "#fff" : "transparent", color: publish === item.value ? "var(--ink)" : "var(--ink-soft)", boxShadow: publish === item.value ? "0 1px 3px rgba(0,0,0,.08)" : "none" }}
              >
                {item.label}
              </button>
            ))}
          </div>
          {usedTypes.length > 1 ? (
            <select value={typeId} onChange={(event) => setTypeId(event.target.value)} className="h-9 shrink-0 rounded-full border border-[var(--hair)] bg-white px-3 text-[13px] font-bold text-[var(--ink-soft)]">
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
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-[13px] font-bold text-[var(--ink-soft)] hover:text-[var(--ink)]"
            >
              <X className="h-3.5 w-3.5" /> Сбросить
            </button>
          ) : null}
        </div>
      </div>

      {visible.length ? (
        <div className="mt-6 grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 sm:gap-x-5 md:grid-cols-4 lg:grid-cols-5 2xl:grid-cols-6">
          {visible.map((card) => (
            <ReelCard key={card.id} card={card} state={stateOf(card)} isNew={isNewReel(card, now)} editable={editable} onOpen={openCard} onTogglePublished={togglePublished} />
          ))}
        </div>
      ) : (
        <div className="mt-16 text-center">
          <div className="display text-[28px]">Здесь пока пусто</div>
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
