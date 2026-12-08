"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Plus } from "lucide-react";
import Link from "next/link";
import { ACCOUNT_LABEL, useAccount } from "@/components/account-context";
import { PlanPrint, usePlanPrint } from "@/components/plan/plan-print";
import {
  ArrowLink,
  DayLabel,
  EmptyWeekStrip,
  FrostTitle,
  HATCH,
  MonthNav,
  PdfButton,
  PlanCover,
  PlanHero,
  PlanSheet,
  PlanStats,
  WeekCard,
  cardMeta,
  monthSummaryRu,
  plural,
  rv,
  todayLabelRu
} from "@/components/plan/plan-ui";
import { useMonthParam, useScrollToWeek, useToday } from "@/components/plan/use-plan-month";
import { monthStats, plannedMonths, slotKey, visibleWeeks, weekFilledCount, type PlanCard, type PlanSlots } from "@/lib/plan/board";
import { DAY_RU, longDateRu, monthNameRu, monthTitleRu, planDate, plannerDayOrder, shortDateRu, toIsoDate, weekRangeRu } from "@/lib/plan/dates";
import type { PlannedDay, PlannedWeek } from "@/lib/types";
import { cn } from "@/lib/utils";

type OpenDay = { week: PlannedWeek; day: PlannedDay };

function pickMonth(months: string[], wanted: string | null, current: string) {
  if (wanted && months.includes(wanted)) return wanted;
  if (months.includes(current)) return current;
  return months.find((month) => month > current) || months[months.length - 1] || current;
}

export function PublicPlan({
  slots,
  cards,
  serverToday,
  initialMonth
}: {
  slots: PlanSlots;
  cards: Record<string, PlanCard>;
  serverToday: string;
  initialMonth: string | null;
}) {
  const { account } = useAccount();
  const { today, current } = useToday(serverToday);
  const months = useMemo(() => plannedMonths(slots, account), [slots, account]);
  const [month, setMonth] = useMonthParam(pickMonth(months, initialMonth, current.month));
  const [open, setOpen] = useState<OpenDay | null>(null);
  const [lastOpen, setLastOpen] = useState<OpenDay | null>(null);

  // Another account may have other months.
  useEffect(() => {
    if (months.length && !months.includes(month)) setMonth(pickMonth(months, null, current.month));
  }, [months, month, current.month, setMonth]);

  const index = months.indexOf(month);
  const weeks = visibleWeeks(slots, account, month);
  const stats = monthStats(slots, account, month);
  const card = (week: PlannedWeek, day: PlannedDay, pos: 0 | 1 | 2) => cards[slots[slotKey({ account, month, week, day, pos })] || ""] || null;
  const pattern = weeks.flatMap((week) => plannerDayOrder.map((day) => Boolean(slots[slotKey({ account, month, week, day, pos: 0 })])));

  const { ref: printRef, printing, print } = usePlanPrint(`План ${ACCOUNT_LABEL[account]} — ${monthTitleRu(month)}`);
  useScrollToWeek(current.month === month ? `week-${current.week}` : null);

  if (!months.length) {
    return (
      <main className="page-shell pb-28 pt-6 sm:pt-10">
        <div className="rv flex items-center gap-2.5 text-[13px] font-medium text-[rgba(18,17,19,.62)]" style={rv(1)}>
          <span className="dot-live" />
          <span suppressHydrationWarning>{todayLabelRu(today)}</span>
        </div>
        <div className="glass noise rv mx-auto mt-8 max-w-lg rounded-[36px] px-6 py-12 text-center sm:py-16" style={rv(2)}>
          <div className={cn("mx-auto grid h-20 w-16 place-items-center rounded-[18px] text-[var(--ink-faint)]", HATCH)}>
            <Plus className="h-5 w-5" />
          </div>
          <h1 className="display mt-6 text-[34px] sm:text-[44px]">
            Плана пока нет
            <span className="display-sub mt-1 text-[22px] sm:text-[28px]">{ACCOUNT_LABEL[account]} · ни одного дня</span>
          </h1>
          <Link href="/admin/plan" className="group mt-7 inline-flex h-12 items-center gap-2.5 rounded-full bg-[var(--ink)] pl-5 pr-2 text-[14px] font-medium text-white transition active:scale-95">
            Собрать план
            <span className="wine grid h-8 w-8 place-items-center rounded-full">
              <ArrowUpRight className="arrow-turn h-4 w-4" />
            </span>
          </Link>
        </div>
      </main>
    );
  }

  // Keep the last day while the sheet slides away.
  const shown = open ?? lastOpen;
  const openMain = shown ? card(shown.week, shown.day, 0) : null;
  const openAlternatives = shown ? ([1, 2] as const).map((pos) => card(shown.week, shown.day, pos)).filter((item): item is PlanCard => Boolean(item)) : [];
  const openDate = shown ? planDate(month, shown.week, shown.day) : null;

  return (
    <>
      <main className="page-shell no-print pb-28 pt-6 sm:pt-10">
        <header className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <PlanHero today={today} title={`План ${ACCOUNT_LABEL[account]}`} sub={monthSummaryRu(month, stats.planned, stats.total)} />
          <div className="rv flex items-center gap-2.5" style={rv(3)}>
            <MonthNav className="flex-1 sm:flex-none" month={month} prev={months[index - 1] || null} next={months[index + 1] || null} onChange={setMonth} />
            <span className="sm:ml-auto lg:ml-0">
              <PdfButton onClick={print} busy={printing} />
            </span>
          </div>
        </header>

        {months.length > 1 ? (
          <nav className="no-scrollbar rv -mx-4 mt-5 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0" style={rv(3)} aria-label="Месяцы">
            {months.map((item) => (
              <button key={item} type="button" className="chip shrink-0" data-active={item === month} onClick={() => setMonth(item)}>
                {monthNameRu(item)}
              </button>
            ))}
          </nav>
        ) : null}

        <div className="mt-6 sm:mt-8">
          <PlanStats stats={stats} pattern={pattern} />
        </div>

        <div className="mt-4 space-y-4 sm:mt-6 sm:space-y-5">
          {weeks.map((week, weekIndex) => {
            // A week with nothing at all is one slim "пока пусто" row instead of four empty frames.
            const weekEmpty = plannerDayOrder.every((day) => !card(week, day, 0) && !card(week, day, 1) && !card(week, day, 2));
            return (
            <WeekCard
              key={`${month}-${week}`}
              id={`week-${week}`}
              index={7 + weekIndex}
              title={`Неделя ${week.replace("week_", "")}`}
              range={weekRangeRu(month, week)}
              current={current.month === month && current.week === week}
              filled={weekFilledCount(slots, account, month, week)}
              empty={weekEmpty ? <EmptyWeekStrip days={plannerDayOrder.length} /> : undefined}
            >
              {plannerDayOrder.map((day) => {
                const date = planDate(month, week, day);
                const iso = date ? toIsoDate(date) : "";
                const main = card(week, day, 0);
                const alternatives = ([1, 2] as const).map((pos) => card(week, day, pos)).filter((item): item is PlanCard => Boolean(item));
                const isToday = iso === today;

                return (
                  <div key={day} className={cn("group/day min-w-0", iso && iso < today && !isToday && "opacity-60 transition-opacity hover:opacity-100")}>
                    <DayLabel short={DAY_RU[day].short} date={date ? shortDateRu(date) : ""} today={isToday} />
                    {main ? (
                      <button
                        type="button"
                        onClick={() => {
                          setOpen({ week, day });
                          setLastOpen({ week, day });
                        }}
                        aria-label={`${DAY_RU[day].long}: ${main.title}`}
                        className={cn(
                          "relative block aspect-[4/5] w-full overflow-hidden rounded-[20px] shadow-[var(--shadow-1)] transition-[transform,box-shadow] duration-500 [transition-timing-function:var(--spring)] hover:-translate-y-1 hover:shadow-[var(--shadow-2)] active:scale-[.97]",
                          isToday && "outline outline-2 outline-offset-[3px] outline-[var(--wine-2)]"
                        )}
                      >
                        <PlanCover card={main} className="absolute inset-0 aspect-auto" imgClassName="group-hover/day:scale-[1.06]" />
                        <FrostTitle title={main.title} sub={main.project_name} />
                      </button>
                    ) : (
                      <div
                        className={cn(
                          "grid w-full place-items-center rounded-[20px] text-[12px] text-[var(--ink-faint)]",
                          weekEmpty ? "h-20 sm:h-24" : "aspect-[4/5]",
                          HATCH,
                          isToday && "outline outline-2 outline-offset-[3px] outline-[var(--wine-2)]"
                        )}
                      >
                        свободно
                      </div>
                    )}
                    <div className={cn("mt-2 flex h-9 items-center gap-1.5 px-0.5", weekEmpty && "hidden")}>
                      {alternatives.length ? (
                        <>
                          {alternatives.map((item) => (
                            <PlanCover key={item.id} card={item} className="aspect-[4/5] w-7 rounded-[8px] shadow-[0_0_0_1.5px_rgba(255,255,255,.9)]" />
                          ))}
                          <span className="ml-0.5 truncate text-[11px] text-[var(--ink-soft)]">
                            +{alternatives.length} {plural(alternatives.length, "запасной", "запасных", "запасных")}
                          </span>
                        </>
                      ) : (
                        <span className="text-[11px] text-[var(--ink-faint)]">без запасных</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </WeekCard>
            );
          })}
        </div>
      </main>

      <PlanSheet
        open={Boolean(open && openMain)}
        onClose={() => setOpen(null)}
        title={shown && openDate ? `${DAY_RU[shown.day].long}, ${longDateRu(openDate)}` : ""}
        subtitle={shown ? `Неделя ${shown.week.replace("week_", "")} · ${weekRangeRu(month, shown.week)}` : null}
      >
        {openMain ? (
          <div className="space-y-4 px-5 pb-6 md:px-6">
            <div className="flex gap-4">
              <PlanCover card={openMain} eager className="aspect-[4/5] w-[132px] rounded-[22px] shadow-[var(--shadow-1)] sm:w-[156px]" />
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="text-[12px] text-[var(--ink-soft)]">Главный ролик</div>
                <div className="mt-1 text-[22px] font-medium leading-[1.1] tracking-[-0.03em] text-[var(--ink)]">{openMain.title}</div>
                {cardMeta(openMain) ? <div className="mt-1.5 text-[14px] text-[var(--ink-soft)]">{cardMeta(openMain)}</div> : null}
                {openMain.link ? (
                  <a
                    href={openMain.link}
                    target="_blank"
                    rel="noreferrer"
                    className="group mt-auto inline-flex h-11 w-fit items-center gap-2 rounded-full bg-[var(--ink)] pl-4 pr-1.5 text-[14px] font-medium text-white transition active:scale-95"
                  >
                    Открыть файл
                    <span className="wine grid h-8 w-8 place-items-center rounded-full">
                      <ArrowUpRight className="arrow-turn h-4 w-4" />
                    </span>
                  </a>
                ) : null}
              </div>
            </div>

            {openAlternatives.length ? (
              <div className="rounded-[26px] bg-[rgba(18,17,19,.035)] p-2">
                <div className="px-3 pb-1 pt-2 text-[12px] text-[var(--ink-soft)]">Если не подойдёт — запасные</div>
                {openAlternatives.map((item, position) => (
                  <div key={item.id} className="flex items-center gap-3 rounded-[20px] p-2 [animation:rise_.6s_var(--spring)_both]" style={{ animationDelay: `${120 + position * 80}ms` }}>
                    <PlanCover card={item} eager className="aspect-[4/5] w-12 rounded-[12px]" />
                    <div className="min-w-0 flex-1">
                      <div className="line-clamp-2 text-[15px] font-medium leading-snug text-[var(--ink)]">{item.title}</div>
                      {cardMeta(item) ? <div className="truncate text-[13px] text-[var(--ink-soft)]">{cardMeta(item)}</div> : null}
                    </div>
                    {item.link ? <ArrowLink href={item.link} label="Открыть файл" /> : null}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </PlanSheet>

      {printing ? <PlanPrint ref={printRef} account={account} month={month} slots={slots} cards={cards} /> : null}
    </>
  );
}
