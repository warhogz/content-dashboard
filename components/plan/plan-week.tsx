"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { FileDown } from "lucide-react";
import { ACCOUNT_LABEL } from "@/components/account-context";
import { PlanItemViewer } from "@/components/plan/plan-item-viewer";
import { cardLink, DropboxButton, HATCH, KindPill, PlanCover, PublishedLight, rv, WinePill } from "@/components/plan/plan-ui";
import { useToday } from "@/components/plan/use-plan-month";
import { usePlanPdf } from "@/components/plan/use-plan-pdf";
import { slotDate, slotKey, type PlanCard, type PlanSlots, type SlotPos } from "@/lib/plan/board";
import { DAY_RU, longDateRu, plannerDayOrder, toIsoDate, weekRangeRu } from "@/lib/plan/dates";
import type { PlannedWeek, ProjectKey } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * One week and nothing else: the page behind the «Ссылка» button of a week.
 * It shows the plan as it is now, so a link sent on Monday stays right after a change on Wednesday.
 * The plan is not edited here; a card opens the same window as everywhere.
 */
export function PlanWeek({ account, month, week, slots, cards, serverToday }: { account: ProjectKey; month: string; week: PlannedWeek; slots: PlanSlots; cards: Record<string, PlanCard>; serverToday: string }) {
  const { today } = useToday(serverToday);
  const [viewing, setViewing] = useState<string | null>(null);
  const close = useCallback(() => setViewing(null), []);
  const pdf = usePlanPdf({ account, month, saving: false });
  const empty = !Object.keys(slots).length;

  return (
    <>
      <main className="page-shell flex min-h-[100dvh] flex-col pb-[max(32px,env(safe-area-inset-bottom))] pt-[max(20px,env(safe-area-inset-top))] sm:pt-8">
        <header className="flex items-end gap-4">
          <div className="min-w-0 flex-1">
            <Link href={`/plan?month=${month}`} className="rv inline-flex h-10 items-center gap-2.5" style={rv(0)} title="Весь план">
              <span className="text-[14px] font-semibold tracking-[.22em]">NOBÉL</span>
              <span className="text-[12px] text-[var(--ink-soft)]">План {ACCOUNT_LABEL[account]}</span>
            </Link>
            <h1 className="display rv mt-2 text-[38px] sm:mt-3 sm:text-[64px]" style={rv(1)}>
              {weekRangeRu(month, week)}
            </h1>
          </div>
          {empty ? null : (
            <button type="button" onClick={() => void pdf.download(week)} disabled={pdf.busy} aria-label="Скачать PDF этой недели" className="wine mb-1 inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-4 text-[14px] font-medium transition active:scale-95 disabled:opacity-60 sm:h-12 sm:px-5">
              <FileDown className={cn("h-4 w-4", pdf.busy && "animate-pulse")} />
              {pdf.busy ? "Готовлю…" : "PDF"}
            </button>
          )}
        </header>

        <section className="mt-6 grid gap-3 sm:mt-9 md:grid-cols-3 md:gap-4 lg:grid-cols-5">
          {plannerDayOrder.map((day, index) => {
            const at = (pos: SlotPos) => cards[slots[slotKey({ account, month, week, day, pos })] || ""] || null;
            const date = slotDate({ month, week, day });
            return (
              <Day
                key={day}
                index={index}
                label={DAY_RU[day].long}
                date={date ? longDateRu(date) : ""}
                today={Boolean(date) && toIsoDate(date!) === today}
                main={at(0)}
                backups={[at(1), at(2)].filter((card): card is PlanCard => Boolean(card))}
                onOpen={setViewing}
              />
            );
          })}
        </section>
      </main>

      <PlanItemViewer itemId={viewing} onClose={close} />
    </>
  );
}

/** Phone: cover on the left, words on the right. Computer: a column with a big cover. */
function Day({ index, label, date, today, main, backups, onOpen }: { index: number; label: string; date: string; today: boolean; main: PlanCard | null; backups: PlanCard[]; onOpen: (id: string) => void }) {
  return (
    <article className={cn("glass rv flex gap-3.5 rounded-[26px] p-2.5 md:flex-col md:gap-3 md:rounded-[30px] md:p-3", today && "outline outline-2 outline-offset-2 outline-[var(--wine-2)]")} style={rv(index + 2)}>
      {main ? (
        <button type="button" onClick={() => onOpen(main.id)} aria-label={`${label}, ${date}: ${main.title} — открыть`} className="group relative w-[124px] shrink-0 self-start overflow-hidden rounded-[18px] transition active:scale-[.98] md:w-full md:rounded-[22px]">
          <PlanCover card={main} eager className="aspect-[4/5] w-full" imgClassName="group-hover:scale-[1.04] !duration-700" />
          <span className="absolute left-2 top-2 flex flex-col items-start gap-1.5">
            <PublishedLight card={main} />
            <KindPill card={main} />
          </span>
        </button>
      ) : (
        <div className={cn("grid aspect-[4/5] w-[124px] shrink-0 place-items-center rounded-[18px] text-[12px] text-[var(--ink-faint)] md:w-full md:rounded-[22px]", HATCH)}>свободно</div>
      )}

      <div className="flex min-w-0 flex-1 flex-col py-1 pr-1 md:px-1 md:pt-0">
        <div className="flex min-h-[22px] flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[var(--ink-soft)]">
          <span>
            <b className={cn("font-medium", today ? "text-[var(--wine)]" : "text-[var(--ink)]")}>{label}</b>, {date}
          </span>
          {today ? <WinePill>сегодня</WinePill> : null}
        </div>
        {main ? (
          <>
            <button type="button" onClick={() => onOpen(main.id)} className="mt-1.5 line-clamp-3 text-left text-[18px] font-medium leading-[1.15] tracking-[-0.03em] md:text-[19px]">
              {main.title}
            </button>
            {main.project_name ? <div className="mt-1 truncate text-[13px] text-[var(--ink-soft)]">{main.project_name}</div> : null}
            {cardLink(main) ? <DropboxButton link={cardLink(main)!} size="md" className="mt-3 self-start md:mt-4" /> : null}
          </>
        ) : null}
        {backups.length ? (
          <div className="mt-auto space-y-2 pt-4">
            {backups.map((card) => (
              <div key={card.id} className="flex items-center gap-2.5 border-t border-[var(--hair)] pt-3">
                <button type="button" onClick={() => onOpen(card.id)} aria-label={`Запасной: ${card.title} — открыть`} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
                  <span className="relative shrink-0">
                    <PlanCover card={card} className="aspect-[4/5] w-10 rounded-[10px]" />
                    <PublishedLight card={card} size="sm" className="absolute left-1 top-1" />
                  </span>
                  <span className="min-w-0 leading-tight">
                    <span className="block text-[11px] text-[var(--ink-faint)]">запасной</span>
                    <span className="mt-0.5 line-clamp-2 text-[12px]">{card.title}</span>
                  </span>
                </button>
                {cardLink(card) ? <DropboxButton link={cardLink(card)!} label={false} className="shrink-0" /> : null}
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </article>
  );
}
