"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { ArrowLeftRight, ArrowUp, BookOpen, CalendarDays, FileDown, Link2Off, Plus, Trash2, X } from "lucide-react";
import { PlanItemViewer } from "@/components/plan/plan-item-viewer";
import { ACCOUNT_LABEL, useAccount } from "@/components/account-context";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { CopyLinkButton } from "@/components/copy-link";
import { PlanMetadataManager } from "@/components/plan-metadata-manager";
import { PLAN_DND_TYPE, PlanLibrary } from "@/components/plan/plan-library";
import { usePlanPdf } from "@/components/plan/use-plan-pdf";
import {
  DayLabel,
  DropboxButton,
  FrostTitle,
  KindPill,
  cardLink,
  HATCH,
  NoLinkPill,
  PdfButton,
  PeriodNav,
  PlanCover,
  PlanHero,
  PlanSheet,
  PlanStats,
  PlanViewSwitch,
  PublishedLight,
  WeekCard,
  monthSummaryRu,
  publishedText,
  rv,
  useIsDesktop
} from "@/components/plan/plan-ui";
import { usePlanEditor } from "@/components/plan/use-plan-editor";
import { usePlanPlace, useToday } from "@/components/plan/use-plan-month";
import { useToast } from "@/components/ui/toast";
import {
  findInWeek,
  firstEmptySlot,
  monthSlotOrder,
  monthStats,
  parseSlotKey,
  plannedCardIds,
  slotDate,
  slotKey,
  visibleWeeks,
  weekFilledCount,
  weekToOpen,
  type PlanCard,
  type PlanSnapshot,
  type SlotPos,
  type SlotRef
} from "@/lib/plan/board";
import { DAY_RU, monthTitleRu, planDate, plannerDayOrder, shiftMonday, shiftMonthKey, shortDateRu, toIsoDate, weekRangeRu } from "@/lib/plan/dates";
import { ACCOUNT_PARAM, accountToParam, planWeekPath } from "@/lib/sections";
import type { PlanMetadataCatalogs, PlannedDay, PlannedWeek, ProjectKey } from "@/lib/types";
import { cn } from "@/lib/utils";

type BoardApi = {
  select: (ref: SlotRef) => void;
  /** «Раскрыть»: look at what stands in the slot, without changing the plan. */
  open: (ref: SlotRef) => void;
  drop: (ref: SlotRef, payload: string) => void;
  clear: (ref: SlotRef) => void;
  promote: (ref: SlotRef) => void;
};

function slotName(ref: SlotRef) {
  const date = slotDate(ref);
  const day = `${DAY_RU[ref.day].short}, ${date ? shortDateRu(date) : ""}`;
  return `${day} · ${ref.pos === 0 ? "главный" : ref.pos === 1 ? "запасной" : "второй запасной"}`;
}

/** Toast text for putting a card into a slot: says so when it moved from another day of the week. */
function placedMessage(slots: Record<string, string>, ref: SlotRef, cardId: string) {
  const from = findInWeek(slots, ref, cardId);
  return from ? `Перенесли: ${slotName(from)} → ${slotName(ref)}` : `Поставили: ${slotName(ref)}`;
}

const noLinkWarning = (card: PlanCard | undefined) => (card && !cardLink(card) ? "У этой карточки нет ссылки на Dropbox" : undefined);

function sameRef(a: SlotRef | null, b: SlotRef) {
  return Boolean(a && slotKey(a) === slotKey(b));
}

/* Spring "drop" for a freshly placed cover, and a soft pulse for the selected empty slot. */
const KEYFRAMES =
  "@keyframes planDrop{0%{opacity:0;transform:scale(.82)}100%{opacity:1;transform:none}}" +
  "@keyframes planPulse{50%{box-shadow:0 0 0 6px rgba(18,17,19,.06)}}";

/** «Ссылка», «PDF», «Очистить» in the header of a week. */
const WEEK_BUTTON =
  "inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-full bg-white/70 px-3 text-[12px] font-medium text-[var(--ink-soft)] shadow-[inset_0_0_0_1px_rgba(18,17,19,.06)] transition-all duration-300 [transition-timing-function:var(--spring)] hover:bg-white hover:text-[var(--ink)] active:scale-95 sm:h-8 sm:min-w-8";

/* ---------- One slot: a cover with a frost title, or a hatched «свободно» box ---------- */

const Slot = memo(function Slot({
  slot,
  card,
  active,
  today,
  compact = false,
  api
}: {
  slot: SlotRef;
  card: PlanCard | null;
  active: boolean;
  today: boolean;
  /** Phone, week with nothing in it: a low box instead of a tall frame. */
  compact?: boolean;
  api: BoardApi;
}) {
  const [over, setOver] = useState(false);
  const main = slot.pos === 0;

  const accepts = (event: DragEvent) => event.dataTransfer.types.includes(PLAN_DND_TYPE);

  return (
    <div className={cn("group/slot relative", main ? "w-full" : "w-10 min-w-0 sm:w-12 lg:w-16 2xl:w-[72px]")}>
      <button
        type="button"
        // A filled slot opens the card (as on the Reels page); an empty one picks the place to fill.
        onClick={() => (card ? api.open(slot) : api.select(slot))}
        draggable={Boolean(card)}
        onDragStart={(event) => {
          event.dataTransfer.setData(PLAN_DND_TYPE, JSON.stringify({ slot: slotKey(slot) }));
          event.dataTransfer.effectAllowed = "move";
        }}
        onDragOver={(event) => {
          if (!accepts(event)) return;
          event.preventDefault();
          if (!over) setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          api.drop(slot, event.dataTransfer.getData(PLAN_DND_TYPE));
        }}
        aria-label={card ? `${slotName(slot)}: ${card.title}${card.published_at ? `, ${publishedText(card)!.toLowerCase()}` : ""} — открыть` : `${slotName(slot)}: выбрать ролик`}
        aria-pressed={active}
        className={cn(
          "relative block w-full overflow-hidden transition-[transform,box-shadow,outline-color] duration-500 [transition-timing-function:var(--spring)] active:scale-[.96]",
          compact && main && !card ? "h-24 sm:aspect-[4/5] sm:h-auto" : "aspect-[4/5]",
          main ? "rounded-[20px]" : "rounded-[10px] lg:rounded-[14px]",
          card ? (main ? "shadow-[var(--shadow-1)] hover:-translate-y-1 hover:shadow-[var(--shadow-2)]" : "shadow-[0_0_0_1.5px_rgba(255,255,255,.9),0_4px_10px_-4px_rgba(18,17,19,.3)]") : HATCH,
          !card && "hover:border-[rgba(18,17,19,.3)] hover:bg-white/50",
          today && main && !active && "outline outline-2 outline-offset-[3px] outline-[var(--wine-2)]",
          active && cn("outline outline-2 outline-[var(--ink)]", main ? "outline-offset-[3px]" : "outline-offset-2"),
          active && !card && "[animation:planPulse_1.8s_ease-in-out_infinite]",
          over && "z-10 scale-[1.04] outline outline-[3px] outline-offset-2 outline-[var(--wine-3)] shadow-[0_24px_48px_-18px_rgba(110,38,57,.55)]"
        )}
      >
        {card ? (
          <span key={card.id} className="absolute inset-0 block [animation:planDrop_.6s_var(--spring)_both]">
            <PlanCover card={card} className="absolute inset-0 aspect-auto" imgClassName={main ? "group-hover/slot:scale-[1.06]" : undefined} />
            {main ? (
              <>
                {card.published_at || card.kind !== "reel" || !cardLink(card) ? (
                  <span className="absolute left-2 top-2 flex flex-col items-start gap-1.5">
                    <PublishedLight card={card} narrow />
                    <KindPill card={card} />
                    <NoLinkPill card={card} />
                    {card.status_slug === "not_ready" ? <span className="frost rounded-full px-2 py-0.5 text-[10px] font-medium text-[#b8632a]">не готова</span> : null}
                  </span>
                ) : null}
                <FrostTitle title={card.title} sub={card.project_name} roomRight={Boolean(cardLink(card))} />
              </>
            ) : (
              <PublishedLight card={card} size="sm" className="absolute left-1.5 top-1.5" />
            )}
          </span>
        ) : (
          <span className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-[var(--ink-faint)]">
            <span
              className={cn(
                "grid place-items-center rounded-full transition-[transform,background,color] duration-500 [transition-timing-function:var(--spring)]",
                main ? "h-9 w-9 bg-white/0 group-hover/slot:scale-110 group-hover/slot:bg-white group-hover/slot:text-[var(--ink)] group-hover/slot:shadow-[var(--shadow-1)]" : "h-5 w-5 lg:h-7 lg:w-7",
                active && main && "wine scale-110 text-white"
              )}
            >
              <Plus className={main ? "h-[18px] w-[18px]" : "h-3.5 w-3.5 lg:h-4 lg:w-4"} strokeWidth={main ? 1.8 : 2} />
            </span>
            {main ? <span className="text-[12px]">{active ? "выберите ролик" : "свободно"}</span> : null}
          </span>
        )}
      </button>

      {/* «Заменить» — always visible, also on phones: the cell itself opens the card, this button picks the place to change. */}
      {card && main ? (
        <button
          type="button"
          onClick={() => api.select(slot)}
          title="Заменить или убрать"
          aria-label={`Заменить: ${card.title}`}
          className={cn(
            "frost group/swap absolute right-2 top-2 z-[3] inline-flex h-8 items-center gap-1 overflow-hidden rounded-full pl-2 pr-2 text-[var(--ink)] transition-[transform,background,color] duration-300 [transition-timing-function:var(--spring)] hover:bg-[var(--ink)] hover:text-white active:scale-95",
            active && "bg-[var(--ink)] text-white"
          )}
        >
          <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
          <span className="max-w-0 whitespace-nowrap text-[12px] font-medium opacity-0 transition-[max-width,opacity,margin] duration-500 [transition-timing-function:var(--spring)] group-hover/swap:ml-0.5 group-hover/swap:max-w-[80px] group-hover/swap:opacity-100">
            Заменить
          </span>
        </button>
      ) : null}

      {/* Backups are small: on touch a little «заменить» badge; with a mouse the hover buttons below do the same. */}
      {card && !main ? (
        <button
          type="button"
          onClick={() => api.select(slot)}
          title="Заменить или убрать"
          aria-label={`Заменить: ${card.title}`}
          className={cn(
            "frost absolute -right-1.5 -top-1.5 z-[3] grid h-5 w-5 place-items-center rounded-full text-[var(--ink)] active:scale-90 lg:hidden",
            active && "bg-[var(--ink)] text-white"
          )}
        >
          <ArrowLeftRight className="h-3 w-3" strokeWidth={2.2} />
        </button>
      ) : null}

      {/* «Открыть в Dropbox» sits over the bottom glass plate, outside the slot button (no button inside a button). */}
      {card && main && cardLink(card) ? <DropboxButton link={cardLink(card)!} className="absolute bottom-[13px] right-[13px] z-[3]" /> : null}

      {/* Mouse-only shortcuts. On touch (iPhone/iPad) «Заменить» opens the picker, which has the same «Главным» / «Убрать» buttons. */}
      {card ? (
        <div className={cn("absolute z-[2] hidden gap-1 lg:group-hover/slot:flex", main ? "right-11 top-2.5" : "-right-1.5 -top-1.5 flex-col")}>
          {!main ? <HoverAction small label="Заменить" onClick={() => api.select(slot)} icon={<ArrowLeftRight className="h-3 w-3" />} /> : null}
          {!main ? <HoverAction small label="Сделать главным" onClick={() => api.promote(slot)} icon={<ArrowUp className="h-3 w-3" />} /> : null}
          <HoverAction small={!main} label="Убрать" onClick={() => api.clear(slot)} icon={<X className={main ? "h-3.5 w-3.5" : "h-3 w-3"} />} />
        </div>
      ) : null}
    </div>
  );
});

function HoverAction({ label, onClick, icon, small }: { label: string; onClick: () => void; icon: React.ReactNode; small?: boolean }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className={cn(
        "frost grid place-items-center rounded-full text-[var(--ink)] transition-[transform,background,color] duration-300 [transition-timing-function:var(--spring)] [animation:fadeUp_.25s_var(--ease)_both] hover:scale-110 hover:bg-[var(--ink)] hover:text-white",
        small ? "h-6 w-6" : "h-7 w-7"
      )}
    >
      {icon}
    </button>
  );
}

/* ---------- A day: main slot + one backup ---------- */

const Day = memo(function Day({
  account,
  month,
  week,
  day,
  main,
  alt1,
  alt2,
  activePos,
  today,
  compact,
  api
}: {
  compact: boolean;
  account: ProjectKey;
  month: string;
  week: PlannedWeek;
  day: PlannedDay;
  main: PlanCard | null;
  alt1: PlanCard | null;
  alt2: PlanCard | null;
  activePos: SlotPos | null;
  today: string;
  api: BoardApi;
}) {
  const ref = (pos: SlotPos): SlotRef => ({ account, month, week, day, pos });
  const date = slotDate(ref(0));
  const iso = date ? toIsoDate(date) : "";
  const isToday = iso === today;

  return (
    <div className={cn("min-w-0", iso && iso < today && "opacity-70 transition-opacity hover:opacity-100")}>
      <DayLabel short={DAY_RU[day].short} date={date ? shortDateRu(date) : ""} today={isToday} />
      <Slot slot={ref(0)} card={main} active={activePos === 0} today={isToday} compact={compact} api={api} />
      <div className={cn("mt-2 items-center gap-2 px-0.5", compact ? "hidden sm:flex" : "flex")}>
        <Slot slot={ref(1)} card={alt1} active={activePos === 1} today={false} api={api} />
        {/* A second backup from before stays where it stands; an empty place for it is never offered. */}
        {alt2 ? <Slot slot={ref(2)} card={alt2} active={activePos === 2} today={false} api={api} /> : null}
        {alt2 ? null : (
          <span className="min-w-0 flex-1 text-[11px] leading-[1.25] text-[var(--ink-faint)] lg:hidden xl:block">
            <span className="block truncate">запасной</span>
            {alt1 ? (
              <span title={alt1.title} className="mt-0.5 line-clamp-2 break-words text-[var(--ink-soft)] xl:line-clamp-3 2xl:text-[12px]">
                {alt1.title}
              </span>
            ) : null}
          </span>
        )}
      </div>
    </div>
  );
});

/** What the confirmation window asks about; `run` does it. Nothing leaves the plan without this window. */
type Removal = { title: string; description: string; label: string; run: () => void };

/* ---------- The editor ---------- */

export function AdminPlan({
  snapshot,
  catalogs,
  serverToday
}: {
  snapshot: PlanSnapshot;
  /** Lists of projects and rooms; null on the public page (editing them needs sign-in). */
  catalogs: PlanMetadataCatalogs | null;
  serverToday: string;
}) {
  const toast = useToast();
  const { account } = useAccount();
  const desktop = useIsDesktop();
  const { today, current } = useToday(serverToday);
  // The month, or one week of it: both are the same plan, the week view just shows nothing else.
  const { month, week: only, monday, openMonth, openWeek } = usePlanPlace(account, current.month);
  const editor = usePlanEditor(snapshot.slots);
  const { slots } = editor;
  const cards = snapshot.cards;
  const [active, setActive] = useState<SlotRef | null>(null);
  const [viewing, setViewing] = useState<SlotRef | null>(null);
  const [lastActive, setLastActive] = useState<SlotRef | null>(null);
  const [catalogsOpen, setCatalogsOpen] = useState(false);
  const [removal, setRemoval] = useState<Removal | null>(null);

  const weeks = only ? [only] : visibleWeeks(slots, account, month);
  const stats = monthStats(slots, account, month, weeks);
  const pattern = weeks.flatMap((week) => plannerDayOrder.map((day) => Boolean(slots[slotKey({ account, month, week, day, pos: 0 })])));
  const plannedIds = useMemo(() => plannedCardIds(slots, account), [slots, account]);
  const cardAt = (ref: SlotRef) => cards[slots[slotKey(ref)] || ""] || null;

  useEffect(() => {
    if (active) setLastActive(active);
  }, [active]);

  // The second backup left its place: that place is gone, so it cannot stay selected.
  useEffect(() => {
    if (active?.pos === 2 && !slots[slotKey(active)]) setActive(null);
  }, [active, slots]);

  // Latest values for the stable callbacks below (so memoized days do not re-render on every change).
  const live = useRef({ account, month, only, active, desktop, current, cards });
  live.current = { account, month, only, active, desktop, current, cards };

  // On a computer the first empty main slot is selected, so you can fill a week by clicking cards in a row.
  const autoSelect = useCallback(() => {
    const { account, month, only, current } = live.current;
    const order = monthSlotOrder(editor.slotsRef.current, account, month, 0, only);
    const start = !only && current.month === month ? order.findIndex((ref) => ref.week === current.week) : 0;
    return firstEmptySlot(editor.slotsRef.current, [...order.slice(Math.max(start, 0)), ...order.slice(0, Math.max(start, 0))]);
  }, [editor.slotsRef]);

  useEffect(() => {
    setActive(desktop ? autoSelect() : null);
  }, [desktop, account, month, only, autoSelect]);

  const pick = useCallback(
    (cardId: string) => {
      const ref = live.current.active;
      if (!ref) {
        toast.push({ title: "Сначала выберите день в плане" });
        return;
      }
      const next = editor.set(ref, cardId, placedMessage(editor.slotsRef.current, ref, cardId), noLinkWarning(live.current.cards[cardId]));
      if (!live.current.desktop) {
        setActive(null);
        return;
      }
      // The next free place of the same sort: main after main, backup after backup.
      setActive(ref.pos === 2 ? null : firstEmptySlot(next, monthSlotOrder(next, ref.account, ref.month, ref.pos, live.current.only), ref));
    },
    [editor, toast]
  );

  const askClear = useCallback(
    (ref: SlotRef, after?: () => void) => {
      const card = live.current.cards[editor.slotsRef.current[slotKey(ref)] || ""];
      if (!card) return;
      setRemoval({
        title: `Убрать «${card.title}» из плана?`,
        description: `${slotName(ref)}. Сама карточка на сайте останется.`,
        label: "Убрать",
        run: () => {
          editor.set(ref, null, "Убрали из плана");
          after?.();
        }
      });
    },
    [editor]
  );

  const askClearWeek = (week: PlannedWeek) => {
    const refs = plannerDayOrder.flatMap((day) => ([0, 1, 2] as SlotPos[]).map((pos): SlotRef => ({ account, month, week, day, pos }))).filter((ref) => slots[slotKey(ref)]);
    const backups = refs.filter((ref) => ref.pos !== 0).length;
    const main = refs.length - backups;
    setRemoval({
      title: `Очистить неделю ${week.replace("week_", "")}?`,
      description: `${weekRangeRu(month, week)}. Из плана уйдут главные: ${main}${backups ? `, запасные: ${backups}` : ""}. Сами карточки на сайте останутся.`,
      label: "Очистить",
      run: () => {
        editor.clearWeek(account, month, week);
        setActive((value) => (value && value.week === week && value.month === month ? null : value));
      }
    });
  };

  const api = useMemo<BoardApi>(
    () => ({
      select: (ref) => setActive((value) => (!live.current.desktop && value && sameRef(value, ref) ? null : ref)),
      open: (ref) => setViewing(ref),
      clear: (ref) => askClear(ref),
      promote: (ref) => {
        editor.move(ref, { ...ref, pos: 0 }, "Теперь это главный ролик");
        setActive((value) => (value && sameRef(value, ref) ? { ...ref, pos: 0 } : value));
      },
      drop: (ref, payload) => {
        try {
          const data = JSON.parse(payload) as { card?: string; slot?: string };
          if (data.card) {
            editor.set(ref, data.card, placedMessage(editor.slotsRef.current, ref, data.card), noLinkWarning(live.current.cards[data.card]));
          } else if (data.slot && data.slot !== slotKey(ref)) {
            editor.move(parseSlotKey(data.slot), ref, "Переставили");
          }
        } catch {
          // Not our drag.
        }
      }
    }),
    [askClear, editor]
  );

  // «Свободно» tile: jump to the first empty day (on a phone this opens the picker for it).
  const fillFree = useCallback(() => {
    const ref = autoSelect();
    if (!ref) return;
    setActive(ref);
    if (live.current.desktop) document.getElementById(`week-${ref.week}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [autoSelect]);

  // Days ahead whose main card has no link: said here, before the PDF is downloaded, so the PDF itself stays clean.
  const withoutLink = weeks
    .flatMap((week) => plannerDayOrder.map((day): SlotRef => ({ account, month, week, day, pos: 0 })))
    .filter((ref) => {
      const card = cardAt(ref);
      const date = slotDate(ref);
      return card && !card.published_at && !cardLink(card) && date && toIsoDate(date) >= today;
    });

  const activeCard = active ? cardAt(active) : null;
  // The phone sheet keeps its last title while it slides away.
  const sheetRef = active ?? lastActive;
  const pdf = usePlanPdf({ account, month, saving: editor.saving });
  const viewItemId = viewing ? slots[slotKey(viewing)] || null : null;
  const closeViewer = useCallback(() => setViewing(null), []);

  const mondayOf = (week: PlannedWeek) => toIsoDate(planDate(month, week, "monday")!);
  const showWeek = (next: string) => {
    openWeek(next);
    window.scrollTo({ top: 0 });
  };
  // «Неделя» opens the week people look for (see weekToOpen); in another month, its first week with something planned.
  const weekToShow = () => {
    const here = current.month === month ? undefined : weeks.find((week) => weekFilledCount(slots, account, month, week));
    return here ? mondayOf(here) : weekToOpen(slots, account, today);
  };
  const isNow = only ? current.month === month && current.week === only : current.month === month;
  const period = only ? weekRangeRu(month, only) : monthTitleRu(month);
  const link = monday ? planWeekPath(monday, account) : `/plan?month=${month}&${ACCOUNT_PARAM}=${accountToParam(account)}`;

  useEffect(() => {
    document.title = `План ${ACCOUNT_LABEL[account]} · ${period} · NOBÉL`;
  }, [account, period]);

  // The column on computers is in the page from the first paint; phones get the same picker in a sheet.
  const renderLibrary = (wide: boolean) => (
    <PlanLibrary
      account={account}
      cards={cards}
      libraryIds={snapshot.library}
      plannedIds={plannedIds}
      active={active}
      activeCard={activeCard}
      activeLabel={active ? slotName(active) : null}
      desktop={wide}
      onPick={pick}
      onClear={() => {
        if (!active) return;
        askClear(active, () => {
          if (!live.current.desktop) setActive(null);
        });
      }}
      onPromote={() => {
        if (!active) return;
        api.promote(active);
        if (!desktop) setActive(null);
      }}
      onOpen={() => {
        if (!active) return;
        const ref = active;
        if (!desktop) setActive(null);
        setViewing(ref);
      }}
    />
  );

  return (
    <>
      <style>{KEYFRAMES}</style>
      <main className="page-shell no-print pb-28 pt-6 sm:pt-10">
        <header className="flex flex-col gap-6 xl:flex-row xl:items-end xl:justify-between">
          <PlanHero
            today={today}
            title={`План ${ACCOUNT_LABEL[account]}`}
            sub={only ? `${period} · ${stats.planned} из ${stats.total} дней` : monthSummaryRu(month, stats.planned, stats.total)}
            note={
              <>
                <span className="rounded-full bg-[var(--wine-soft)] px-2.5 py-0.5 text-[12px] text-[var(--wine)]">правка</span>
                <span className={cn("text-[12px] text-[var(--ink-soft)] transition-opacity duration-300", editor.saving ? "opacity-100" : "opacity-0")}>сохраняем…</span>
              </>
            }
          />
          <div className="rv flex flex-col gap-2 sm:gap-2.5 xl:items-end" style={rv(3)}>
            <div className="flex items-center gap-2 sm:gap-2.5">
              <PlanViewSwitch
                week={Boolean(only)}
                onMonth={() => openMonth(month)}
                onWeek={() => openWeek(weekToShow())}
                className="h-12 flex-1 !bg-white/60 sm:flex-none [&>button]:!h-10 [&>button]:flex-1 sm:[&>button]:!min-w-[92px]"
              />
              <CopyLinkButton
                path={link}
                title={only ? "Скопировать ссылку на эту неделю" : "Скопировать ссылку на этот месяц"}
                message={only ? `Ссылка на неделю ${period} скопирована` : `Ссылка на план, ${period.toLowerCase()}, скопирована`}
                className="h-12 shrink-0 bg-white/80 px-4 text-[14px] shadow-[inset_0_0_0_1px_rgba(18,17,19,.05)] transition hover:bg-white active:scale-95"
              />
            </div>
            <div className="flex items-center gap-2 sm:gap-2.5">
            <PeriodNav
              className="min-w-0 flex-1 sm:flex-none"
              label={period}
              unit={only ? "week" : "month"}
              onStep={(delta) => (monday ? openWeek(shiftMonday(monday, delta)) : openMonth(shiftMonthKey(month, delta)))}
            />
            {!isNow ? (
              <button
                type="button"
                className="chip h-12 w-12 shrink-0 justify-center px-0 sm:w-auto sm:px-4"
                onClick={() => (only ? openWeek(toIsoDate(planDate(current.month, current.week, "monday")!)) : openMonth(current.month))}
                aria-label="Сегодня"
                title={only ? "К этой неделе" : "К текущему месяцу"}
              >
                <CalendarDays className="h-4 w-4" strokeWidth={1.7} />
                <span className="hidden sm:inline">Сегодня</span>
              </button>
            ) : null}
            {catalogs ? (
              <button type="button" className="chip h-12 w-12 shrink-0 justify-center px-0 sm:w-auto sm:px-4" onClick={() => setCatalogsOpen(true)} aria-label="Справочники" title="Справочники">
                <BookOpen className="h-4 w-4" strokeWidth={1.7} />
                <span className="hidden sm:inline">Справочники</span>
              </button>
            ) : null}
            <span className="shrink-0 sm:ml-auto xl:ml-0">
              <PdfButton onClick={() => void pdf.download(only)} busy={pdf.busy} week={Boolean(only)} />
            </span>
            </div>
          </div>
        </header>

        {withoutLink.length ? (
          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[22px] bg-[#fbeee2] px-4 py-3 text-[#7d3f16] [animation:fadeUp_.4s_var(--ease)_both] sm:mt-6">
            <span className="inline-flex items-center gap-2 text-[14px] font-medium">
              <Link2Off className="h-4 w-4 shrink-0" strokeWidth={1.8} />
              Нет ссылки на Dropbox
            </span>
            <span className="flex flex-wrap gap-1.5">
              {withoutLink.map((ref) => {
                const date = slotDate(ref);
                return (
                  <button
                    key={slotKey(ref)}
                    type="button"
                    onClick={() => {
                      setActive(ref);
                      if (desktop) document.getElementById(`week-${ref.week}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }}
                    title={cardAt(ref)?.title}
                    className="h-9 rounded-full bg-white/80 px-3 text-[13px] font-medium transition hover:bg-white active:scale-95"
                  >
                    {DAY_RU[ref.day].short}, {date ? shortDateRu(date) : ""}
                  </button>
                );
              })}
            </span>
          </div>
        ) : null}

        {/* One week on a phone: the week itself comes first, its count is already on the card. */}
        <div className={cn("mt-6 sm:mt-8", only && "hidden sm:block")}>
          <PlanStats stats={stats} pattern={pattern} onFree={fillFree} />
        </div>

        <div className="mt-4 sm:mt-6 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="space-y-4 sm:space-y-5">
            {weeks.map((week, weekIndex) => {
              const filled = weekFilledCount(slots, account, month, week);
              const weekEmpty = plannerDayOrder.every((day) => !slots[slotKey({ account, month, week, day, pos: 0 })] && !slots[slotKey({ account, month, week, day, pos: 1 })] && !slots[slotKey({ account, month, week, day, pos: 2 })]);
              return (
                <WeekCard
                  key={`${month}-${week}`}
                  id={`week-${week}`}
                  index={7 + weekIndex}
                  title={`Неделя ${week.replace("week_", "")}`}
                  range={weekRangeRu(month, week)}
                  current={current.month === month && current.week === week}
                  filled={filled}
                  onOpen={only ? undefined : () => showWeek(mondayOf(week))}
                  extra={
                    <>
                    {/* In the week view the link and the PDF are at the top of the page. */}
                    {!weekEmpty && !only ? (
                      <CopyLinkButton
                        path={planWeekPath(mondayOf(week), account)}
                        title="Скопировать ссылку на эту неделю"
                        message={`Ссылка на неделю ${weekRangeRu(month, week)} скопирована`}
                        className={cn(WEEK_BUTTON, "flex-1 sm:flex-none")}
                      />
                    ) : null}
                    {!weekEmpty && !only ? (
                      <button
                        type="button"
                        onClick={() => void pdf.download(week)}
                        disabled={pdf.busy}
                        title="Скачать PDF этой недели"
                        aria-label={`Скачать PDF: неделя ${week.replace("week_", "")}`}
                        className={cn(WEEK_BUTTON, "flex-1 disabled:opacity-50 sm:flex-none")}
                      >
                        <FileDown className="h-3.5 w-3.5" />
                        PDF
                      </button>
                    ) : null}
                    {!weekEmpty ? (
                      <button
                        type="button"
                        aria-label="Очистить неделю"
                        title="Очистить неделю"
                        onClick={() => askClearWeek(week)}
                        className={WEEK_BUTTON}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span className="hidden xl:inline">Очистить</span>
                      </button>
                    ) : null}
                    </>
                  }
                >
                  {plannerDayOrder.map((day) => {
                    const ref = (pos: SlotPos): SlotRef => ({ account, month, week, day, pos });
                    const activeHere = active && active.account === account && active.month === month && active.week === week && active.day === day;
                    return (
                      <Day
                        key={day}
                        account={account}
                        month={month}
                        week={week}
                        day={day}
                        main={cardAt(ref(0))}
                        alt1={cardAt(ref(1))}
                        alt2={cardAt(ref(2))}
                        activePos={activeHere ? active.pos : null}
                        today={today}
                        compact={weekEmpty}
                        api={api}
                      />
                    );
                  })}
                </WeekCard>
              );
            })}
          </div>

          <aside className="hidden lg:block">
            <div className="sticky top-[96px] h-[calc(100dvh-112px)]">
              <div className="glass noise rv h-full overflow-hidden rounded-[32px]" style={rv(6)}>
                {renderLibrary(true)}
              </div>
            </div>
          </aside>
        </div>
      </main>

      <PlanSheet
        open={!desktop && Boolean(active)}
        onClose={() => setActive(null)}
        title={sheetRef ? slotName(sheetRef) : ""}
        subtitle={sheetRef ? `Неделя ${sheetRef.week.replace("week_", "")} · ${weekRangeRu(sheetRef.month, sheetRef.week)}` : null}
      >
        {renderLibrary(false)}
      </PlanSheet>

      <PlanSheet open={catalogsOpen} onClose={() => setCatalogsOpen(false)} title="Справочники" subtitle="Проекты и комнаты, из которых выбирают в карточке ролика" wide>
        <div className="p-5">
          {catalogs ? <PlanMetadataManager catalogs={catalogs} /> : null}
        </div>
      </PlanSheet>

      <PlanItemViewer itemId={viewItemId} catalogs={catalogs} onClose={closeViewer} />

      <ConfirmDialog
        open={Boolean(removal)}
        onOpenChange={(open) => !open && setRemoval(null)}
        title={removal?.title ?? ""}
        description={removal?.description ?? ""}
        confirmLabel={removal?.label}
        onConfirm={() => {
          removal?.run();
          setRemoval(null);
        }}
      />
    </>
  );
}
