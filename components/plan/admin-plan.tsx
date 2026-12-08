"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { ArrowUp, BookOpen, Download, Plus, Trash2, X } from "lucide-react";
import { ACCOUNT_LABEL, useAccount } from "@/components/account-context";
import { PlanMetadataManager } from "@/components/plan-metadata-manager";
import { PLAN_DND_TYPE, PlanLibrary } from "@/components/plan/plan-library";
import { PlanPrint, usePlanPrint } from "@/components/plan/plan-print";
import { LimePill, MonthNav, PlanCover, PlanSheet, RoundButton, StatTiles, plural, useIsDesktop } from "@/components/plan/plan-ui";
import { usePlanEditor } from "@/components/plan/use-plan-editor";
import { useMonthParam, useScrollToWeek, useToday } from "@/components/plan/use-plan-month";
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
  type PlanCard,
  type PlanSnapshot,
  type SlotPos,
  type SlotRef
} from "@/lib/plan/board";
import { DAY_RU, monthTitleRu, plannerDayOrder, shiftMonthKey, shortDateRu, toIsoDate, weekRangeRu } from "@/lib/plan/dates";
import type { PlanMetadataCatalogs, PlannedDay, PlannedWeek, ProjectKey } from "@/lib/types";
import { cn } from "@/lib/utils";

type BoardApi = {
  select: (ref: SlotRef) => void;
  drop: (ref: SlotRef, payload: string) => void;
  clear: (ref: SlotRef) => void;
  promote: (ref: SlotRef) => void;
};

function slotName(ref: SlotRef) {
  const date = slotDate(ref);
  const day = `${DAY_RU[ref.day].short}, ${date ? shortDateRu(date) : ""}`;
  return ref.pos === 0 ? `${day} · главный` : `${day} · запасной ${ref.pos}`;
}

/** Toast text for putting a card into a slot: says so when it moved from another day of the week. */
function placedMessage(slots: Record<string, string>, ref: SlotRef, cardId: string) {
  const from = findInWeek(slots, ref, cardId);
  return from ? `Перенесли: ${slotName(from)} → ${slotName(ref)}` : `Поставили: ${slotName(ref)}`;
}

function sameRef(a: SlotRef | null, b: SlotRef) {
  return Boolean(a && slotKey(a) === slotKey(b));
}

/* ---------- One slot: a cover, or an empty dashed box ---------- */

const Slot = memo(function Slot({
  slot,
  card,
  active,
  api
}: {
  slot: SlotRef;
  card: PlanCard | null;
  active: boolean;
  api: BoardApi;
}) {
  const [over, setOver] = useState(false);
  const main = slot.pos === 0;

  const accepts = (event: DragEvent) => event.dataTransfer.types.includes(PLAN_DND_TYPE);

  return (
    <div className="group relative shrink-0">
      <button
        type="button"
        onClick={() => api.select(slot)}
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
        aria-label={card ? `${slotName(slot)}: ${card.title}` : `${slotName(slot)}: выбрать ролик`}
        className={cn(
          "relative block transition",
          main ? "w-[68px] rounded-[14px] md:w-[76px] xl:w-[64px] 2xl:w-[76px]" : "w-9 rounded-[8px]",
          active && "ring-2 ring-[var(--ink)] ring-offset-2 ring-offset-white",
          over && "ring-4 ring-[var(--accent-lime,#d4f25a)]"
        )}
      >
        <PlanCover
          card={card}
          className={cn("w-full rounded-[inherit]", !card && "border-2 border-dashed border-[var(--hair)] bg-transparent group-hover:border-[var(--ink-faint)]")}
        />
        {!card ? (
          <Plus className={cn("absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-[var(--ink-faint)]", main ? "h-5 w-5" : "h-3.5 w-3.5")} />
        ) : null}
      </button>

      {card ? (
        <div className={cn("absolute hidden flex-col gap-1 lg:group-hover:flex", main ? "right-1 top-1" : "-right-1.5 -top-1.5")}>
          {!main ? <HoverAction label="Сделать главным" onClick={() => api.promote(slot)} icon={<ArrowUp className="h-3 w-3" />} /> : null}
          <HoverAction label="Убрать" onClick={() => api.clear(slot)} icon={<X className="h-3 w-3" />} />
        </div>
      ) : null}
    </div>
  );
});

function HoverAction({ label, onClick, icon }: { label: string; onClick: () => void; icon: React.ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className="grid h-5 w-5 place-items-center rounded-full border border-[var(--hair)] bg-white text-[var(--ink)] hover:bg-[var(--ink)] hover:text-white"
    >
      {icon}
    </button>
  );
}

/* ---------- A day: main slot + two alternatives ---------- */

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
  api
}: {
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

  return (
    <div className="flex min-w-0 gap-3 py-3 md:py-0">
      <Slot slot={ref(0)} card={main} active={activePos === 0} api={api} />
      <div className="flex min-w-0 flex-1 flex-col">
        <button type="button" onClick={() => api.select(ref(0))} className="min-w-0 text-left">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px] font-semibold text-[var(--ink-faint)]">
            <span className="whitespace-nowrap">
              {DAY_RU[day].short}, {date ? shortDateRu(date) : ""}
            </span>
            {iso === today ? <LimePill>сегодня</LimePill> : null}
          </div>
          <div className={cn("mt-1 line-clamp-2 text-[14px] font-semibold leading-snug tracking-[-0.01em]", main ? "text-[var(--ink)]" : "text-[var(--ink-faint)]")}>
            {main ? main.title : "Выбрать ролик"}
          </div>
        </button>
        <div className="mt-auto flex items-end gap-2 pt-2">
          <Slot slot={ref(1)} card={alt1} active={activePos === 1} api={api} />
          <Slot slot={ref(2)} card={alt2} active={activePos === 2} api={api} />
          <span className="pb-0.5 text-[11px] leading-tight text-[var(--ink-faint)] lg:hidden 2xl:inline">запасные</span>
        </div>
      </div>
    </div>
  );
});

/* ---------- Week header with a two-step «Очистить» ---------- */

function WeekHeader({ week, month, filled, isCurrent, onClear }: { week: PlannedWeek; month: string; filled: number; isCurrent: boolean; onClear: () => void }) {
  const [confirming, setConfirming] = useState(false);
  useEffect(() => {
    if (!confirming) return;
    const timer = window.setTimeout(() => setConfirming(false), 3000);
    return () => window.clearTimeout(timer);
  }, [confirming]);

  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-2.5 gap-y-2 sm:mb-5">
      <h2 className="whitespace-nowrap text-[17px] font-bold tracking-[-0.02em] text-[var(--ink)]">Неделя {week.replace("week_", "")}</h2>
      <span className="whitespace-nowrap text-[13px] text-[var(--ink-faint)]">{weekRangeRu(month, week)}</span>
      {isCurrent ? <LimePill>эта неделя</LimePill> : null}
      <span className="ml-auto text-[15px] font-bold tabular-nums text-[var(--ink)]">
        {filled}
        <span className="text-[13px] font-semibold text-[var(--ink-faint)]">/4</span>
      </span>
      {filled || confirming ? (
        <button
          type="button"
          aria-label="Очистить неделю"
          onClick={() => {
            if (confirming) {
              setConfirming(false);
              onClear();
            } else setConfirming(true);
          }}
          className={cn(
            "inline-flex h-8 items-center rounded-full px-3 text-[12px] font-semibold transition",
            confirming ? "bg-[#b42318] text-white" : "bg-[var(--hair-soft)] text-[var(--ink-soft)] hover:text-[var(--ink)]"
          )}
        >
          {confirming ? (
            "Точно очистить?"
          ) : (
            <>
              <Trash2 className="h-3.5 w-3.5 sm:hidden" />
              <span className="hidden sm:inline">Очистить</span>
            </>
          )}
        </button>
      ) : null}
    </div>
  );
}

/* ---------- The editor ---------- */

export function AdminPlan({
  snapshot,
  catalogs,
  serverToday,
  initialMonth
}: {
  snapshot: PlanSnapshot;
  catalogs: PlanMetadataCatalogs;
  serverToday: string;
  initialMonth: string | null;
}) {
  const toast = useToast();
  const { account } = useAccount();
  const desktop = useIsDesktop();
  const { today, current } = useToday(serverToday);
  const [month, setMonth] = useMonthParam(initialMonth || current.month);
  const editor = usePlanEditor(snapshot.slots);
  const { slots } = editor;
  const cards = snapshot.cards;
  const [active, setActive] = useState<SlotRef | null>(null);
  const [catalogsOpen, setCatalogsOpen] = useState(false);

  const weeks = visibleWeeks(slots, account, month);
  const stats = monthStats(slots, account, month);
  const plannedIds = useMemo(() => plannedCardIds(slots, account), [slots, account]);
  const cardAt = (ref: SlotRef) => cards[slots[slotKey(ref)] || ""] || null;

  // Latest values for the stable callbacks below (so memoized days do not re-render on every change).
  const live = useRef({ account, month, active, desktop, current });
  live.current = { account, month, active, desktop, current };

  // On a computer the first empty main slot is selected, so you can fill a week by clicking cards in a row.
  const autoSelect = useCallback(() => {
    const { account, month, current } = live.current;
    const order = monthSlotOrder(editor.slotsRef.current, account, month, 0);
    const start = current.month === month ? order.findIndex((ref) => ref.week === current.week) : 0;
    return firstEmptySlot(editor.slotsRef.current, [...order.slice(Math.max(start, 0)), ...order.slice(0, Math.max(start, 0))]);
  }, [editor.slotsRef]);

  useEffect(() => {
    setActive(desktop ? autoSelect() : null);
  }, [desktop, account, month, autoSelect]);

  const pick = useCallback(
    (cardId: string) => {
      const ref = live.current.active;
      if (!ref) {
        toast.push({ title: "Сначала выберите день в плане" });
        return;
      }
      const next = editor.set(ref, cardId, placedMessage(editor.slotsRef.current, ref, cardId));
      if (!live.current.desktop) {
        setActive(null);
        return;
      }
      if (ref.pos === 0) {
        setActive(firstEmptySlot(next, monthSlotOrder(next, ref.account, ref.month, 0), ref));
      } else {
        const other = { ...ref, pos: (ref.pos === 1 ? 2 : 1) as SlotPos };
        setActive(next[slotKey(other)] ? ref : other);
      }
    },
    [editor, toast]
  );

  const api = useMemo<BoardApi>(
    () => ({
      select: (ref) => setActive((value) => (!live.current.desktop && value && sameRef(value, ref) ? null : ref)),
      clear: (ref) => editor.set(ref, null, "Убрали из плана"),
      promote: (ref) => {
        editor.move(ref, { ...ref, pos: 0 }, "Теперь это главный ролик");
        setActive((value) => (value && sameRef(value, ref) ? { ...ref, pos: 0 } : value));
      },
      drop: (ref, payload) => {
        try {
          const data = JSON.parse(payload) as { card?: string; slot?: string };
          if (data.card) {
            editor.set(ref, data.card, placedMessage(editor.slotsRef.current, ref, data.card));
          } else if (data.slot && data.slot !== slotKey(ref)) {
            editor.move(parseSlotKey(data.slot), ref, "Переставили");
          }
        } catch {
          // Not our drag.
        }
      }
    }),
    [editor]
  );

  const activeCard = active ? cardAt(active) : null;
  const { ref: printRef, printing, print } = usePlanPrint(`План ${ACCOUNT_LABEL[account]} — ${monthTitleRu(month)}`);
  useScrollToWeek(current.month === month ? `week-${current.week}` : null);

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
        api.clear(active);
        if (!desktop) setActive(null);
      }}
      onPromote={() => {
        if (!active) return;
        api.promote(active);
        if (!desktop) setActive(null);
      }}
    />
  );

  return (
    <>
      <main className="page-shell no-print pb-10 pt-5 lg:pt-8">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-[var(--ink-faint)]">
              Правка плана · {ACCOUNT_LABEL[account]}
              <span className={cn("transition-opacity", editor.saving ? "opacity-100" : "opacity-0")}>· сохраняем…</span>
            </div>
            <MonthNav month={month} prev={shiftMonthKey(month, -1)} next={shiftMonthKey(month, 1)} onChange={setMonth} />
          </div>
          <div className="flex items-center gap-2">
            {month !== current.month ? (
              <button type="button" className="chip" onClick={() => setMonth(current.month)}>
                Сегодня
              </button>
            ) : null}
            <button type="button" className="chip" onClick={() => setCatalogsOpen(true)}>
              <BookOpen className="h-4 w-4" />
              Справочники
            </button>
            <RoundButton label="Скачать PDF" onClick={print} disabled={printing}>
              <Download className="h-4 w-4" />
            </RoundButton>
          </div>
        </header>

        <div className="mb-4 mt-5 sm:mb-6 sm:mt-6">
          <StatTiles
            tiles={[
              { tone: "green", label: "Запланировано", value: stats.planned, unit: `/ ${stats.total}` },
              { tone: "peach", label: "Запасных", value: stats.backups },
              { tone: "rose", label: "Свободно", value: stats.empty, unit: plural(stats.empty, "день", "дня", "дней") }
            ]}
          />
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-8 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="space-y-4 sm:space-y-5">
            {weeks.map((week) => (
              <section key={week} id={`week-${week}`} className="panel scroll-mt-20 p-4 sm:p-5">
                <WeekHeader
                  week={week}
                  month={month}
                  filled={weekFilledCount(slots, account, month, week)}
                  isCurrent={current.month === month && current.week === week}
                  onClear={() => {
                    editor.clearWeek(account, month, week);
                    setActive((value) => (value && value.week === week && value.month === month ? null : value));
                  }}
                />
                <div className="grid divide-y divide-[var(--hair-soft)] md:grid-cols-4 md:gap-5 md:divide-y-0 lg:grid-cols-2 [&>*:first-child]:pt-0 lg:gap-y-6 xl:grid-cols-4">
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
                        api={api}
                      />
                    );
                  })}
                </div>
              </section>
            ))}
          </div>

          <aside className="hidden lg:block">
            <div className="panel sticky top-[92px] h-[calc(100dvh-108px)] overflow-hidden">{renderLibrary(true)}</div>
          </aside>
        </div>
      </main>

      <PlanSheet open={!desktop && Boolean(active)} onClose={() => setActive(null)} title={active ? slotName(active) : ""} subtitle={active ? `Неделя ${active.week.replace("week_", "")}` : null}>
        {renderLibrary(false)}
      </PlanSheet>

      <PlanSheet open={catalogsOpen} onClose={() => setCatalogsOpen(false)} title="Справочники" subtitle="Проекты и комнаты, из которых выбирают в карточке ролика" wide>
        <div className="p-5">
          <PlanMetadataManager catalogs={catalogs} />
        </div>
      </PlanSheet>

      {printing ? <PlanPrint ref={printRef} account={account} month={month} slots={slots} cards={cards} /> : null}
    </>
  );
}
