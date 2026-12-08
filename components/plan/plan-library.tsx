"use client";

import { memo, useDeferredValue, useMemo, useState } from "react";
import { ArrowUp, Search, X } from "lucide-react";
import { PlanCover, cardMeta } from "@/components/plan/plan-ui";
import type { PlanCard, SlotRef } from "@/lib/plan/board";
import type { ProjectKey } from "@/lib/types";
import { cn } from "@/lib/utils";

export const PLAN_DND_TYPE = "application/x-nobel-plan";

const PAGE = 48;

const LibraryItem = memo(function LibraryItem({
  card,
  planned,
  current,
  draggable,
  onPick
}: {
  card: PlanCard;
  planned: boolean;
  current: boolean;
  draggable: boolean;
  onPick: (cardId: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onPick(card.id)}
      draggable={draggable}
      onDragStart={(event) => {
        event.dataTransfer.setData(PLAN_DND_TYPE, JSON.stringify({ card: card.id }));
        event.dataTransfer.effectAllowed = "copyMove";
      }}
      className={cn("group min-w-0 text-left", current && "pointer-events-none")}
      title={card.title}
    >
      <div className="relative">
        <PlanCover
          card={card}
          className={cn(
            "w-full rounded-[14px] transition group-hover:brightness-95",
            current && "ring-2 ring-[var(--ink)] ring-offset-2 ring-offset-white"
          )}
        />
        {planned || card.status_slug === "trial" ? (
          <div className="absolute left-1 top-1 flex flex-col items-start gap-1">
            {planned ? <span className="rounded-full bg-[var(--accent-lime,#d4f25a)] px-2 py-0.5 text-[10px] font-bold text-[var(--ink)]">в плане</span> : null}
            {card.status_slug === "trial" ? (
              <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[var(--ink)]">пробный</span>
            ) : null}
          </div>
        ) : null}
      </div>
      <div className="mt-1.5 line-clamp-2 text-[12px] font-semibold leading-tight text-[var(--ink)]">{card.title}</div>
    </button>
  );
});

/**
 * The cards that can go into the plan. With a selected slot it is the picker:
 * shows what is there now, lets you remove it / make it the main one, and one tap on a card puts it in.
 */
export function PlanLibrary({
  account,
  cards,
  libraryIds,
  plannedIds,
  active,
  activeCard,
  activeLabel,
  desktop,
  onPick,
  onClear,
  onPromote
}: {
  account: ProjectKey;
  cards: Record<string, PlanCard>;
  libraryIds: string[];
  plannedIds: Set<string>;
  active: SlotRef | null;
  activeCard: PlanCard | null;
  activeLabel: string | null;
  desktop: boolean;
  onPick: (cardId: string) => void;
  onClear: () => void;
  onPromote: () => void;
}) {
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const deferredQuery = useDeferredValue(query);

  const list = useMemo(() => {
    const words = deferredQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
    // Stable order (newest first): cards must not jump under the cursor while you are picking.
    return libraryIds
      .map((id) => cards[id])
      .filter((card) => card && card.project_key === account)
      .filter((card) => {
        if (!words.length) return true;
        const haystack = `${card.title} ${card.project_name || ""} ${card.room_zone || ""} ${card.type_title || ""}`.toLowerCase();
        return words.every((word) => haystack.includes(word));
      });
  }, [account, cards, deferredQuery, libraryIds]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      {desktop ? (
        <div className="px-5 pb-2 pt-5">
          <div className="text-[12px] font-semibold text-[var(--ink-faint)]">{active ? "Выбран день" : "Ролики"}</div>
          <div className="mt-0.5 text-[17px] font-bold tracking-[-0.02em] text-[var(--ink)]">{activeLabel || "Нажмите на день в плане"}</div>
          {!active ? (
            <p className="mt-1 text-[13px] leading-snug text-[var(--ink-soft)]">Потом нажмите на ролик — или просто перетащите ролик на нужный день.</p>
          ) : null}
        </div>
      ) : null}

      {active && activeCard ? (
        <div className="mx-4 mt-2 flex items-center gap-3 rounded-[20px] bg-[var(--hair-soft)] p-2.5">
          <PlanCover card={activeCard} eager className="w-10 rounded-[10px]" />
          <div className="min-w-0 flex-1">
            <div className="text-[12px] font-semibold text-[var(--ink-faint)]">Сейчас стоит</div>
            <div className="truncate text-[14px] font-semibold text-[var(--ink)]">{activeCard.title}</div>
            {cardMeta(activeCard) ? <div className="truncate text-[12px] text-[var(--ink-soft)]">{cardMeta(activeCard)}</div> : null}
          </div>
          {active.pos !== 0 ? (
            <button type="button" onClick={onPromote} className="chip h-9 px-3" data-active="true" title="Поменять местами с главным">
              <ArrowUp className="h-4 w-4" /> Главным
            </button>
          ) : null}
          <button type="button" onClick={onClear} className="chip h-9 px-3" title="Убрать из плана">
            <X className="h-4 w-4" /> Убрать
          </button>
        </div>
      ) : null}

      <div className="px-4 pb-2 pt-3 lg:px-5">
        <label className="relative block">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-faint)]" />
          <input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setLimit(PAGE);
            }}
            placeholder="Найти ролик"
            className="field h-11 rounded-full pl-10"
          />
        </label>
        <div className="mt-2 text-[12px] text-[var(--ink-faint)]">
          {active ? (activeCard ? "Нажмите на ролик, чтобы заменить" : "Нажмите на ролик, чтобы поставить") : `${list.length} роликов`}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 lg:px-5">
        {list.length ? (
          <div className="grid grid-cols-3 gap-x-2.5 gap-y-3 sm:grid-cols-4 lg:grid-cols-3">
            {list.slice(0, limit).map((card) => (
              <LibraryItem
                key={card.id}
                card={card}
                planned={plannedIds.has(card.id)}
                current={activeCard?.id === card.id}
                draggable={desktop}
                onPick={onPick}
              />
            ))}
          </div>
        ) : (
          <div className="py-10 text-center text-[14px] text-[var(--ink-soft)]">{query ? "Ничего не нашлось" : "Нет роликов для этого аккаунта"}</div>
        )}
        {list.length > limit ? (
          <button type="button" onClick={() => setLimit((value) => value + PAGE * 2)} className="chip mx-auto mt-4 flex">
            Показать ещё · {list.length - limit}
          </button>
        ) : null}
      </div>
    </div>
  );
}
