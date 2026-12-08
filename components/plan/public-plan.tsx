"use client";

import { useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import { ACCOUNT_LABEL, useAccount } from "@/components/account-context";
import { PlanPrint, usePlanPrint } from "@/components/plan/plan-print";
import { ArrowLink, LimePill, MonthNav, PlanCover, PlanSheet, StatTiles, cardMeta, plural } from "@/components/plan/plan-ui";
import { useMonthParam, useScrollToWeek, useToday } from "@/components/plan/use-plan-month";
import { Button } from "@/components/ui/button";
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

  // Another account may have other months.
  useEffect(() => {
    if (months.length && !months.includes(month)) setMonth(pickMonth(months, null, current.month));
  }, [months, month, current.month, setMonth]);

  const index = months.indexOf(month);
  const weeks = visibleWeeks(slots, account, month);
  const stats = monthStats(slots, account, month);
  const card = (week: PlannedWeek, day: PlannedDay, pos: 0 | 1 | 2) => cards[slots[slotKey({ account, month, week, day, pos })] || ""] || null;

  const { ref: printRef, printing, print } = usePlanPrint(`План ${ACCOUNT_LABEL[account]} — ${monthTitleRu(month)}`);
  useScrollToWeek(current.month === month ? `week-${current.week}` : null);

  if (!months.length) {
    return (
      <main className="page-shell py-10">
        <div className="panel mx-auto max-w-md px-6 py-12 text-center">
          <div className="text-[13px] font-semibold text-[var(--ink-faint)]">План · {ACCOUNT_LABEL[account]}</div>
          <h1 className="display mt-2 text-[30px] font-bold tracking-[-0.03em] text-[var(--ink)]">Плана пока нет</h1>
          <p className="mt-2 text-[15px] text-[var(--ink-soft)]">Его можно собрать в режиме правки.</p>
        </div>
      </main>
    );
  }

  const openMain = open ? card(open.week, open.day, 0) : null;
  const openAlternatives = open ? ([1, 2] as const).map((pos) => card(open.week, open.day, pos)).filter((item): item is PlanCard => Boolean(item)) : [];
  const openDate = open ? planDate(month, open.week, open.day) : null;

  return (
    <>
      <main className="page-shell no-print pb-10 pt-5 sm:pt-8">
        <header className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="mb-2 text-[13px] font-semibold text-[var(--ink-faint)]">План публикаций · {ACCOUNT_LABEL[account]}</div>
            <MonthNav month={month} prev={months[index - 1] || null} next={months[index + 1] || null} onChange={setMonth} />
          </div>
          <Button onClick={print} disabled={printing} className="h-10 rounded-full px-4" aria-label="Скачать PDF">
            <Download className="h-4 w-4" />
            <span className="hidden sm:inline">Скачать PDF</span>
          </Button>
        </header>

        {months.length > 1 ? (
          <nav className="no-scrollbar -mx-4 mt-5 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0" aria-label="Месяцы">
            {months.map((item) => (
              <button key={item} type="button" className="chip" data-active={item === month} onClick={() => setMonth(item)}>
                {monthNameRu(item)}
              </button>
            ))}
          </nav>
        ) : null}

        <div className="mt-5 sm:mt-6">
          <StatTiles
            tiles={[
              { tone: "green", label: "Запланировано", value: stats.planned, unit: `/ ${stats.total}` },
              { tone: "peach", label: "Запасных", value: stats.backups },
              { tone: "rose", label: "Свободно", value: stats.empty, unit: plural(stats.empty, "день", "дня", "дней") }
            ]}
          />
        </div>

        <div className="mt-4 space-y-4 sm:mt-6 sm:space-y-5">
          {weeks.map((week) => {
            const isCurrent = current.month === month && current.week === week;
            const filled = weekFilledCount(slots, account, month, week);
            return (
              <section key={week} id={`week-${week}`} className="panel scroll-mt-20 p-4 sm:p-6">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
                  <h2 className="whitespace-nowrap text-[17px] font-bold tracking-[-0.02em] text-[var(--ink)]">Неделя {week.replace("week_", "")}</h2>
                  <span className="whitespace-nowrap text-[13px] text-[var(--ink-faint)]">{weekRangeRu(month, week)}</span>
                  {isCurrent ? <LimePill>эта неделя</LimePill> : null}
                  <span className="ml-auto text-[15px] font-bold tabular-nums text-[var(--ink)]">
                    {filled}
                    <span className="text-[13px] font-semibold text-[var(--ink-faint)]">/4</span>
                  </span>
                </div>

                {!filled ? <p className="pt-3 text-[14px] text-[var(--ink-faint)]">Пока ничего не запланировано</p> : null}
                <div className={cn("mt-3 grid divide-y divide-[var(--hair-soft)] sm:mt-5 md:grid-cols-4 md:gap-5 md:divide-y-0", !filled && "hidden")}>
                  {plannerDayOrder.map((day) => {
                    const date = planDate(month, week, day);
                    const main = card(week, day, 0);
                    const alternatives = ([1, 2] as const).map((pos) => card(week, day, pos)).filter((item): item is PlanCard => Boolean(item));
                    const iso = date ? toIsoDate(date) : "";

                    return (
                      <button
                        key={day}
                        type="button"
                        disabled={!main}
                        onClick={() => setOpen({ week, day })}
                        className={cn("flex gap-3 py-3 text-left first:pt-0 md:py-0", iso < today && "opacity-55")}
                      >
                        <PlanCover card={main} className={cn("w-[68px] rounded-[16px] md:w-[84px]", !main && "border-2 border-dashed border-[var(--hair)] bg-transparent")} />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px] font-semibold text-[var(--ink-faint)]">
                            <span className="whitespace-nowrap">
              {DAY_RU[day].short}, {date ? shortDateRu(date) : ""}
            </span>
                            {iso === today ? <LimePill>сегодня</LimePill> : null}
                          </div>
                          {main ? (
                            <>
                              <div className="mt-1 line-clamp-3 text-[15px] font-semibold leading-snug tracking-[-0.01em] text-[var(--ink)]">{main.title}</div>
                              {main.project_name ? <div className="mt-0.5 truncate text-[13px] text-[var(--ink-faint)]">{main.project_name}</div> : null}
                            </>
                          ) : (
                            <div className="mt-1 text-[14px] text-[var(--ink-faint)]">Пусто</div>
                          )}
                          {alternatives.length ? (
                            <div className="mt-2 flex items-center gap-1.5">
                              {alternatives.map((item) => (
                                <PlanCover key={item.id} card={item} className="w-6 rounded-[6px]" />
                              ))}
                              <span className="ml-1 text-[12px] text-[var(--ink-faint)]">+{alternatives.length} {plural(alternatives.length, "запасной", "запасных", "запасных")}</span>
                            </div>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </main>

      <PlanSheet
        open={Boolean(open && openMain)}
        onClose={() => setOpen(null)}
        title={open && openDate ? `${DAY_RU[open.day].long}, ${longDateRu(openDate)}` : ""}
        subtitle={open ? `Неделя ${open.week.replace("week_", "")}` : null}
      >
        {openMain ? (
          <div className="space-y-5 px-5 pb-6 md:px-6">
            <div className="flex gap-4">
              <PlanCover card={openMain} eager className="w-[128px] rounded-[20px] sm:w-[150px]" />
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="text-[12px] font-semibold text-[var(--ink-faint)]">Главный ролик</div>
                <div className="mt-1 text-[22px] font-bold leading-tight tracking-[-0.03em] text-[var(--ink)]">{openMain.title}</div>
                {cardMeta(openMain) ? <div className="mt-1 text-[14px] text-[var(--ink-soft)]">{cardMeta(openMain)}</div> : null}
                {openMain.link ? (
                  <a
                    href={openMain.link}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-auto inline-flex h-11 w-fit items-center rounded-full bg-[var(--ink)] px-5 text-[14px] font-semibold text-white"
                  >
                    Открыть файл
                  </a>
                ) : null}
              </div>
            </div>

            {openAlternatives.length ? (
              <div className="rounded-[24px] bg-[var(--hair-soft)] p-2">
                <div className="px-3 pb-1 pt-2 text-[12px] font-semibold text-[var(--ink-faint)]">Если не подойдёт — запасные</div>
                {openAlternatives.map((item) => (
                  <div key={item.id} className="flex items-center gap-3 rounded-[18px] p-2">
                    <PlanCover card={item} eager className="w-11 rounded-[10px]" />
                    <div className="min-w-0 flex-1">
                      <div className="line-clamp-2 text-[15px] font-semibold leading-snug text-[var(--ink)]">{item.title}</div>
                      {cardMeta(item) ? <div className="truncate text-[13px] text-[var(--ink-faint)]">{cardMeta(item)}</div> : null}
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
