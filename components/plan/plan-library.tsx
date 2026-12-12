"use client";

import { memo, useDeferredValue, useMemo, useState } from "react";
import { ArrowUp, Search, X } from "lucide-react";
import { DropboxButton, KindPill, NoLinkPill, PlanCover, cardLink, cardMeta } from "@/components/plan/plan-ui";
import { isTrashCard, NOT_READY_SLUG, type PlanCard, type PlanKind, type SlotRef } from "@/lib/plan/board";
import type { ProjectKey } from "@/lib/types";
import { cn } from "@/lib/utils";

export const PLAN_DND_TYPE = "application/x-nobel-plan";

const PAGE = 48;

type KindFilter = "all" | PlanKind;
const KIND_FILTERS: { value: KindFilter; label: string }[] = [
  { value: "all", label: "Все" },
  { value: "reel", label: "Рилс" },
  { value: "post", label: "Карусели" },
  { value: "carousel", label: "System" }
];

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
      className={cn("group min-w-0 text-left transition-transform duration-300 [transition-timing-function:var(--spring)] active:scale-95", draggable && "cursor-grab active:cursor-grabbing", current && "pointer-events-none")}
      title={card.title}
    >
      <div
        className={cn(
          "relative overflow-hidden rounded-[16px] shadow-[0_1px_2px_rgba(18,17,19,.06),0_8px_18px_-10px_rgba(18,17,19,.35)] transition-[transform,box-shadow] duration-500 [transition-timing-function:var(--spring)] group-hover:-translate-y-0.5 group-hover:shadow-[var(--shadow-2)]",
          current && "outline outline-2 outline-offset-2 outline-[var(--ink)]"
        )}
      >
        <PlanCover card={card} className="aspect-[4/5] w-full" imgClassName="group-hover:scale-[1.06]" />
        {planned || card.kind !== "reel" || card.status_slug === "trial" || isTrashCard(card) || !cardLink(card) ? (
          <div className="absolute left-1.5 top-1.5 flex flex-col items-start gap-1">
            {planned ? <span className="wine rounded-full px-2 py-0.5 text-[10px] font-medium">в плане</span> : null}
            <KindPill card={card} small />
            <NoLinkPill card={card} />
            {card.status_slug === NOT_READY_SLUG ? <span className="frost rounded-full px-2 py-0.5 text-[10px] font-medium text-[#b8632a]">не готова</span> : null}
            {isTrashCard(card) ? (
              <span className="frost rounded-full px-2 py-0.5 text-[10px] font-medium text-[var(--ink-soft)]">из корзины</span>
            ) : card.status_slug === "trial" ? (
              <span className="frost rounded-full px-2 py-0.5 text-[10px] font-medium text-[var(--ink)]">пробный</span>
            ) : null}
          </div>
        ) : null}
        {current ? (
          <div className="absolute inset-0 grid place-items-center bg-[rgba(18,17,19,.28)]">
            <span className="frost rounded-full px-2.5 py-1 text-[11px] font-medium">стоит сейчас</span>
          </div>
        ) : null}
      </div>
      <div className="mt-1.5 line-clamp-2 px-0.5 text-[12px] font-medium leading-tight tracking-[-0.01em] text-[var(--ink)]">{card.title}</div>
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
  onPromote,
  onOpen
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
  /** «Раскрыть» the card that stands in the picked slot. */
  onOpen?: () => void;
}) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<KindFilter>("all");
  const [limit, setLimit] = useState(PAGE);
  const deferredQuery = useDeferredValue(query);

  const list = useMemo(() => {
    const words = deferredQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
    // Stable order (newest first): cards must not jump under the cursor while you are picking.
    return libraryIds
      .map((id) => cards[id])
      .filter((card) => card && card.project_key === account)
      .filter((card) => kind === "all" || card.kind === kind)
      .filter((card) => {
        if (!words.length) return true;
        const haystack = `${card.title} ${cardMeta(card)} ${card.type_title || ""}`.toLowerCase();
        return words.every((word) => haystack.includes(word));
      });
  }, [account, cards, deferredQuery, libraryIds, kind]);

  // Kinds this account has at all: no empty chips.
  const kinds = useMemo(() => {
    const present = new Set(libraryIds.map((id) => cards[id]).filter((card) => card && card.project_key === account).map((card) => card.kind));
    return KIND_FILTERS.filter((item) => item.value === "all" || present.has(item.value));
  }, [account, cards, libraryIds]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      {desktop ? (
        <div className="px-5 pb-2 pt-5">
          <div className="flex items-center gap-2 text-[12px] text-[var(--ink-soft)]">
            <span className={cn("h-[7px] w-[7px] rounded-full", active ? "dot-live" : "bg-[rgba(18,17,19,.2)]")} />
            {active ? "Выбран день" : "Ролики и карусели"}
          </div>
          <div key={activeLabel || "none"} className="mt-1 text-[19px] font-medium leading-tight tracking-[-0.03em] text-[var(--ink)] [animation:fadeUp_.4s_var(--ease)_both]">
            {activeLabel || "Нажмите на день в плане"}
          </div>
          {!active ? (
            <p className="mt-1 text-[13px] leading-snug text-[var(--ink-soft)]">Потом нажмите на ролик или карусель — или просто перетащите на нужный день.</p>
          ) : null}
        </div>
      ) : null}

      {active && activeCard ? (
        <div key={activeCard.id} className="mx-4 mt-2 rounded-[22px] bg-white/75 p-2.5 shadow-[inset_0_0_0_1px_rgba(18,17,19,.05)] [animation:rise_.5s_var(--spring)_both] lg:mx-5">
          {/* Text on its own row, buttons under it: nothing overlaps on a narrow panel. */}
          <button type="button" onClick={onOpen} disabled={!onOpen} title="Открыть карточку" className="flex w-full min-w-0 items-center gap-3 rounded-[14px] text-left transition hover:bg-white/70 active:scale-[.98]">
            <PlanCover card={activeCard} eager className="aspect-[4/5] w-12 shrink-0 rounded-[12px]" />
            <span className="min-w-0 flex-1">
              <span className="block text-[12px] text-[var(--ink-soft)]">Сейчас стоит</span>
              <span className="block truncate text-[14px] font-medium text-[var(--ink)]">{activeCard.title}</span>
              {cardMeta(activeCard) ? <span className="block truncate text-[12px] text-[var(--ink-soft)]">{cardMeta(activeCard)}</span> : null}
            </span>
            {onOpen ? <span className="shrink-0 pr-1 text-[12px] font-medium text-[var(--ink-soft)]">Открыть ›</span> : null}
          </button>
          {!cardLink(activeCard) ? <p className="mt-2 px-1 text-[12px] leading-snug text-[#b8632a]">Нет ссылки на Dropbox. Добавьте её в карточке, чтобы в PDF появилась кнопка.</p> : null}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {cardLink(activeCard) ? <DropboxButton link={cardLink(activeCard)!} size="md" className="h-9" /> : null}
            {active.pos !== 0 ? (
              <button type="button" onClick={onPromote} className="chip h-9 px-3" data-active="true" title="Поменять местами с главным">
                <ArrowUp className="h-4 w-4" /> Главным
              </button>
            ) : null}
            <button type="button" onClick={onClear} className="chip h-9 bg-[rgba(18,17,19,.05)] px-3" title="Убрать из плана">
              <X className="h-4 w-4" /> Убрать
            </button>
          </div>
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
            placeholder="Найти ролик или карусель"
            className="field h-11 rounded-full bg-white/80 pl-10 !text-[16px] sm:!text-[15px]"
          />
        </label>
        {kinds.length > 2 ? (
          <div className="no-scrollbar -mx-1 mt-2 flex gap-1.5 overflow-x-auto px-1">
            {kinds.map((item) => (
              <button
                key={item.value}
                type="button"
                className="chip h-8 shrink-0 px-3 text-[13px]"
                data-active={kind === item.value}
                onClick={() => {
                  setKind(item.value);
                  setLimit(PAGE);
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
        ) : null}
        <div className="mt-2 px-1 text-[12px] text-[var(--ink-soft)]">
          {active ? (activeCard ? "Нажмите, чтобы заменить" : "Нажмите, чтобы поставить") : `В списке: ${list.length}`}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 lg:px-5">
        {list.length ? (
          <div className="grid grid-cols-3 gap-x-2.5 gap-y-3.5 sm:grid-cols-4 lg:grid-cols-3">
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
          <div className="py-10 text-center text-[14px] text-[var(--ink-soft)]">{query || kind !== "all" ? "Ничего не нашлось" : "Нечего ставить для этого аккаунта"}</div>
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
