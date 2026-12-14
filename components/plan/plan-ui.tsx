"use client";

import { memo, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowUpRight, CalendarCheck, Check, ChevronLeft, ChevronRight, CircleDashed, FileDown, ImageOff, Layers, Plus, X } from "lucide-react";
import { useCountUp } from "@/components/use-count-up";
import { coverCandidates, resolveCardPreviewUrl } from "@/lib/dropbox-links";
import type { PlanCard } from "@/lib/plan/board";
import { formatCarouselNumber } from "@/lib/carousels";
import { monthNameRu, monthTitleRu, plannerDayOrder } from "@/lib/plan/dates";
import { shortDate } from "@/lib/reels";
import { cn } from "@/lib/utils";
import { bigNumberClass } from "@/lib/num-size";

/** Hatched "free" box, the same as on the reels page. */
export const HATCH =
  "border border-dashed border-[rgba(18,17,19,.15)] bg-[repeating-linear-gradient(135deg,rgba(18,17,19,.035)_0_6px,transparent_6px_12px)]";

/** Stagger index for the `.rv` rise animation. */
export function rv(index: number) {
  return { "--i": index } as CSSProperties;
}

export function coverUrl(card: PlanCard | null | undefined) {
  return card?.thumbnail_url ? resolveCardPreviewUrl(card.thumbnail_url, { variant: "canvas-512" }) : null;
}

/** Cover in a fixed box (9:16 unless the class says otherwise): the layout never jumps, the image fades in. */
export const PlanCover = memo(function PlanCover({
  card,
  className,
  imgClassName,
  eager = false
}: {
  card: PlanCard | null | undefined;
  className?: string;
  imgClassName?: string;
  eager?: boolean;
}) {
  // Dropbox covers go through our own site (it answers with the saved copy).
  const candidates = useMemo(() => coverCandidates(card?.thumbnail_url, { variant: "canvas-512" }), [card?.thumbnail_url]);
  const [failed, setFailed] = useState<string[]>([]);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const src = candidates.find((value) => !failed.includes(value)) ?? null;
  const showImage = Boolean(src);

  return (
    <div className={cn("relative aspect-[9/16] shrink-0 overflow-hidden bg-[var(--paper-deep)]", className)}>
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src!}
          alt=""
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          draggable={false}
          // A cached or server-rendered image can finish before hydration, so onLoad never fires: check on mount too.
          ref={(img) => {
            if (img?.complete && img.naturalWidth > 0 && loadedSrc !== src) setLoadedSrc(src);
          }}
          onLoad={() => setLoadedSrc(src)}
          onError={() => setFailed((list) => (src ? [...list, src] : list))}
          className={cn(
            "absolute inset-0 h-full w-full object-cover transition-[opacity,transform] duration-300 [transition-timing-function:var(--ease)]",
            loadedSrc === src ? "opacity-100" : "opacity-0",
            imgClassName
          )}
        />
      ) : card ? (
        <div className="absolute inset-0 grid place-items-center text-[var(--ink-faint)]">
          <ImageOff className="h-4 w-4" strokeWidth={1.5} />
        </div>
      ) : null}
    </div>
  );
});

export function useIsDesktop() {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 1024px)");
    const update = () => setDesktop(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return desktop;
}

const SHEET_EXIT_MS = 280;

/** Glass bottom sheet on phones, floating glass side panel on wide screens. Slides in on a spring and out again. */
export function PlanSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  wide = false
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  wide?: boolean;
}) {
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const frame = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
      return () => cancelAnimationFrame(frame);
    }
    setShown(false);
    const timer = window.setTimeout(() => setMounted(false), SHEET_EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!mounted || typeof document === "undefined") return null;

  return createPortal(
    <div className="no-print fixed inset-0 z-50 flex items-end md:items-stretch md:justify-end md:p-3">
      <button
        type="button"
        aria-label="Закрыть"
        className={cn("absolute inset-0 bg-[rgba(18,17,19,.26)] backdrop-blur-[10px] transition-opacity duration-300", shown ? "opacity-100" : "opacity-0")}
        onClick={onClose}
      />
      <section
        role="dialog"
        aria-modal="true"
        className={cn(
          "relative flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-[32px] bg-[rgba(255,255,255,.86)] shadow-[inset_0_1px_0_#fff,0_40px_100px_-30px_rgba(18,17,19,.5)] backdrop-blur-[40px] backdrop-saturate-[1.8] md:max-h-none md:rounded-[32px]",
          "transition-[transform,opacity] duration-500 [transition-timing-function:var(--spring)]",
          shown ? "translate-y-0 opacity-100 md:translate-x-0" : "translate-y-full md:translate-x-[calc(100%+24px)] md:translate-y-0",
          wide ? "md:w-[540px]" : "md:w-[460px]"
        )}
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="mx-auto mt-2.5 h-[5px] w-10 shrink-0 rounded-full bg-[rgba(18,17,19,.15)] md:hidden" />
        <header className="flex items-start gap-3 px-5 pb-3 pt-3 md:px-6 md:pt-6">
          <div className="min-w-0 flex-1">
            <h2 className="text-[20px] font-medium leading-tight tracking-[-0.03em] text-[var(--ink)]">{title}</h2>
            {subtitle ? <div className="mt-0.5 text-[13px] text-[var(--ink-soft)]">{subtitle}</div> : null}
          </div>
          <button type="button" onClick={onClose} aria-label="Закрыть" className="icon-btn h-10 w-10 shrink-0 shadow-none" style={{ background: "rgba(18,17,19,.05)" }}>
            <X className="h-[18px] w-[18px]" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
      </section>
    </div>,
    document.body
  );
}

/** White circle icon button. */
export function RoundButton({ label, onClick, disabled, children, className }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={cn("icon-btn h-10 w-10 shrink-0 disabled:pointer-events-none disabled:opacity-30", className)}
    >
      {children}
    </button>
  );
}

/** White circle with ↗ that opens a link in a new tab. */
export function ArrowLink({ href, label }: { href: string; label: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" aria-label={label} title={label} className="icon-btn group h-10 w-10 shrink-0">
      <ArrowUpRight className="arrow-turn h-[18px] w-[18px]" />
    </a>
  );
}

const WEEKDAYS = ["Воскресенье", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"];
const MONTHS_GEN = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

/** "2026-12-07" → "Понедельник, 7 декабря" */
export function todayLabelRu(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(year, (month || 1) - 1, day || 1);
  return `${WEEKDAYS[date.getDay()]}, ${date.getDate()} ${MONTHS_GEN[date.getMonth()]}`;
}

/** "декабрь · 12 из 16 дней" */
export function monthSummaryRu(month: string, planned: number, total: number) {
  return `${monthNameRu(month).toLowerCase()} · ${planned} из ${total} ${plural(total, "дня", "дней", "дней")}`;
}

/** Big two-tone page title with today's date above it. */
export function PlanHero({ today, title, sub, note }: { today: string; title: ReactNode; sub: ReactNode; note?: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="rv flex items-center gap-2.5 text-[13px] font-medium text-[rgba(18,17,19,.62)]" style={rv(1)}>
        <span className="dot-live" />
        <span suppressHydrationWarning>{todayLabelRu(today)}</span>
        {note}
      </div>
      <h1 className="display rv mt-3 text-[40px] sm:mt-4 sm:text-[68px]" style={rv(2)}>
        {title}
        <span className="display-sub mt-1 text-[24px] tracking-[-0.035em] sm:text-[56px] sm:tracking-[-0.045em]">{sub}</span>
      </h1>
    </div>
  );
}

/** Glass pill: ‹ Декабрь 2026 › or ‹ 14–18 дек › */
export function PeriodNav({ label, unit, onStep, className }: { label: string; unit: "month" | "week"; onStep: (delta: -1 | 1) => void; className?: string }) {
  return (
    <div className={cn("glass noise inline-flex h-12 shrink-0 items-center gap-1 rounded-full p-1", className)}>
      <RoundButton label={unit === "week" ? "Предыдущая неделя" : "Предыдущий месяц"} onClick={() => onStep(-1)}>
        <ChevronLeft className="h-4 w-4" />
      </RoundButton>
      <div className="min-w-0 flex-1 overflow-hidden text-center sm:min-w-[150px]">
        <span key={label} className="inline-block whitespace-nowrap text-[15px] font-medium tracking-[-0.02em] [animation:fadeUp_.45s_var(--ease)_both]">
          {label}
        </span>
      </div>
      <RoundButton label={unit === "week" ? "Следующая неделя" : "Следующий месяц"} onClick={() => onStep(1)}>
        <ChevronRight className="h-4 w-4" />
      </RoundButton>
    </div>
  );
}

/** «Месяц | Неделя» */
export function PlanViewSwitch({ week, onMonth, onWeek, className }: { week: boolean; onMonth: () => void; onWeek: () => void; className?: string }) {
  return (
    <div className={cn("seg", className)} role="radiogroup" aria-label="Показывать план">
      <button type="button" role="radio" aria-checked={!week} data-active={!week} onClick={week ? onMonth : undefined}>
        Месяц
      </button>
      <button type="button" role="radio" aria-checked={week} data-active={week} onClick={week ? undefined : onWeek}>
        Неделя
      </button>
    </div>
  );
}

/** Burgundy «PDF месяца» / «PDF недели» pill: what is on screen goes into the file. */
export function PdfButton({ onClick, busy, week = false }: { onClick: () => void; busy: boolean; week?: boolean }) {
  const title = week ? "PDF недели" : "PDF месяца";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      aria-label={`Скачать ${title}`}
      className="wine group inline-flex h-12 shrink-0 items-center gap-2 rounded-full pl-4 pr-2 text-[14px] font-medium transition active:scale-95 disabled:opacity-60 sm:pl-5"
    >
      <span className="sm:hidden">{busy ? "…" : "PDF"}</span>
      <span className="hidden sm:inline">{busy ? "Готовим…" : title}</span>
      <span className="grid h-8 w-8 place-items-center rounded-full bg-white/[.18]">
        <FileDown className={cn("h-4 w-4 transition-transform duration-300 [transition-timing-function:var(--spring)] group-hover:translate-y-0.5", busy && "animate-pulse")} />
      </span>
    </button>
  );
}

/* ---------- Stat tiles ---------- */

function Big({ value, unit, dark }: { value: number; unit: ReactNode; dark?: boolean }) {
  const shown = useCountUp(value);
  return (
    <div className="flex min-w-0 items-end gap-2.5">
      <span className={cn("num shrink-0", bigNumberClass(value, "76"))}>{shown}</span>
      <span className={cn("mb-1 min-w-0 text-[12px] leading-snug sm:text-[13px]", dark ? "text-white/65" : "text-[var(--ink-soft)]")}>{unit}</span>
    </div>
  );
}

function TileHead({ icon, title, sub, dark, corner }: { icon: ReactNode; title: string; sub: string; dark?: boolean; corner?: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 sm:items-center">
      <span className={cn("hidden h-9 w-9 shrink-0 place-items-center rounded-full backdrop-blur sm:grid", dark ? "bg-white/[.12]" : "bg-white/45")}>{icon}</span>
      <div className="min-w-0 leading-tight">
        <div className="text-[14px] font-medium leading-[1.15] sm:truncate sm:text-[15px] sm:leading-tight">{title}</div>
        <div className={cn("mt-0.5 line-clamp-2 text-[11.5px] leading-snug sm:mt-0 sm:truncate sm:text-[12px]", dark ? "text-white/65" : "text-[var(--ink-soft)]")}>{sub}</div>
      </div>
      {corner ? <span className="ml-auto shrink-0">{corner}</span> : null}
    </div>
  );
}

const TILE = "tile rv flex min-h-[150px] flex-col justify-between gap-4 rounded-[24px] p-3.5 text-left sm:min-h-[200px] sm:rounded-[28px] sm:p-5";

export type PlanStatsValue = { planned: number; total: number; backups: number; empty: number };

/**
 * Three mesh tiles: planned (with a dot per day, lit when the day has a reel), backups, free days.
 * `pattern` is one boolean per day in week order; `onFree` makes the free tile a button.
 */
export function PlanStats({ stats, pattern, onFree }: { stats: PlanStatsValue; pattern: boolean[]; onFree?: () => void }) {
  const weeks: boolean[][] = [];
  const perWeek = plannerDayOrder.length;
  for (let index = 0; index < pattern.length; index += perWeek) weeks.push(pattern.slice(index, index + perWeek));
  const share = stats.total ? stats.planned / stats.total : 0;
  const backupShare = stats.total ? Math.min(1, stats.backups / stats.total) : 0;

  const freeBody = (
    <>
      <span className="sheen" />
      <TileHead
        icon={<CircleDashed className="h-[17px] w-[17px]" strokeWidth={1.6} />}
        title="Свободно"
        sub={onFree ? "нажми — выберем первый" : "дней без ролика"}
        corner={
          onFree && stats.empty ? (
            <span className="hidden h-9 w-9 place-items-center rounded-full bg-white/60 sm:grid">
              <ArrowUpRight className="arrow-turn h-4 w-4" />
            </span>
          ) : null
        }
      />
      <div>
        <Big value={stats.empty} unit={stats.empty ? <>{plural(stats.empty, "день", "дня", "дней")}<br />пусто</> : <>всё<br />заполнено</>} />
        <div className="mt-2.5 flex h-2 gap-1 sm:mt-3.5">
          {Array.from({ length: Math.min(stats.total, 20) }, (_, index) => (
            <i
              key={index}
              className={cn("flex-1 rounded-full", index < stats.empty ? "bg-[repeating-linear-gradient(135deg,rgba(18,17,19,.28)_0_2px,transparent_2px_4px)] shadow-[inset_0_0_0_1px_rgba(18,17,19,.12)]" : "bg-white/55")}
            />
          ))}
        </div>
      </div>
    </>
  );

  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4">
      <div className={cn(TILE, "t-wine col-span-2 sm:col-span-1")} style={rv(4)}>
        <TileHead dark icon={<CalendarCheck className="h-[17px] w-[17px]" strokeWidth={1.6} />} title="Запланировано" sub="главных роликов" corner={<span className="text-[12px] text-white/65">{Math.round(share * 100)}%</span>} />
        <div>
          <Big dark value={stats.planned} unit={<>из {stats.total}<br />{plural(stats.total, "дня", "дней", "дней")}</>} />
          <div className="mt-2.5 flex gap-2 sm:mt-3.5 sm:gap-2.5">
            {weeks.map((days, week) => (
              <div key={week} className="flex flex-1 gap-1">
                {days.map((on, day) => (
                  <i
                    key={day}
                    className={cn("h-2 flex-1 rounded-full", on ? "bg-white shadow-[0_0_10px_rgba(255,210,220,.85)] [animation:twinkle_2.8s_ease-in-out_infinite]" : "bg-white/[.16]")}
                    style={on ? { animationDelay: `${((week * perWeek + day) % 5) * 0.45}s` } : undefined}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className={cn(TILE, "t-peach")} style={rv(5)}>
        <TileHead icon={<Layers className="h-[17px] w-[17px]" strokeWidth={1.6} />} title="Запасные" sub="если главный не подойдёт" />
        <div>
          <Big value={stats.backups} unit={<>{plural(stats.backups, "ролик", "ролика", "роликов")}<br />в запасе</>} />
          <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-white/55 sm:mt-3.5">
            <i className="block h-full origin-left rounded-full bg-[var(--ink)] [animation:growX_1.1s_var(--spring)_.4s_both]" style={{ width: `${Math.max(backupShare * 100, stats.backups ? 6 : 0)}%` }} />
          </div>
        </div>
      </div>

      {onFree ? (
        <button type="button" onClick={onFree} disabled={!stats.empty} className={cn(TILE, "t-green tile-hover group disabled:cursor-default")} style={rv(6)}>
          {freeBody}
        </button>
      ) : (
        <div className={cn(TILE, "t-green")} style={rv(6)}>
          {freeBody}
        </div>
      )}
      <style>{"@keyframes growX{from{transform:scaleX(0)}}"}</style>
    </div>
  );
}

/* ---------- Week card ---------- */

/** Burgundy pill for "сегодня" / "эта неделя". */
export function WinePill({ children }: { children: ReactNode }) {
  return <span className="wine inline-flex h-[22px] items-center whitespace-nowrap rounded-full px-2.5 text-[11px] font-medium">{children}</span>;
}

/** One little bar per plan day: how many of the week's days have a main reel. */
export function WeekMeter({ filled }: { filled: number }) {
  return (
    <span className="flex items-center gap-2" title={`${filled} из ${plannerDayOrder.length} дней`}>
      <span className="flex gap-[3px]">
        {plannerDayOrder.map((_day, index) => (
          <i
            key={index}
            className={cn("h-3.5 w-[5px] rounded-full transition-colors duration-500", index < filled ? "bg-[var(--wine-2)]" : "bg-[rgba(18,17,19,.1)]")}
          />
        ))}
      </span>
      <span className="text-[14px] font-medium tabular-nums text-[var(--ink)]">
        {filled}
        <span className="text-[var(--ink-faint)]">/{plannerDayOrder.length}</span>
      </span>
    </span>
  );
}

/** Glass card for one week: title row (with an optional extra control) and the day columns. */
export function WeekCard({
  id,
  index,
  title,
  range,
  current,
  filled,
  extra,
  empty,
  onOpen,
  children
}: {
  id: string;
  index: number;
  title: string;
  range: string;
  current: boolean;
  filled: number;
  extra?: ReactNode;
  /** Shown instead of the day columns (a slim "пока пусто" row for a week with nothing in it). */
  empty?: ReactNode;
  /** Month view: the title opens this week alone. */
  onOpen?: () => void;
  children?: ReactNode;
}) {
  return (
    <section id={id} className="glass noise rv scroll-mt-24 rounded-[28px] p-3.5 sm:rounded-[36px] sm:p-[22px]" style={rv(index)}>
      {/* Phone: title + pill on one line, dates under them, meter on the right, buttons in their own row. Computer: one line. */}
      <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-3 px-0.5 sm:flex-nowrap", empty ? "" : "mb-3.5 sm:mb-[18px]")}>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-x-2.5">
            <h2 className="whitespace-nowrap text-[19px] font-medium tracking-[-0.03em] text-[var(--ink)] sm:text-[21px]">
              {onOpen ? (
                <button type="button" onClick={onOpen} title="Открыть только эту неделю" className="group/open inline-flex items-center gap-0.5 transition-colors hover:text-[var(--wine)]">
                  {title}
                  <ChevronRight className="h-4 w-4 text-[var(--ink-faint)] transition-transform duration-300 group-hover/open:translate-x-0.5 group-hover/open:text-[var(--wine)]" />
                </button>
              ) : (
                title
              )}
            </h2>
            <span className="hidden whitespace-nowrap text-[13px] text-[var(--ink-soft)] xl:inline">{range}</span>
            {current ? <WinePill>эта неделя</WinePill> : null}
          </div>
          <div className="mt-0.5 whitespace-nowrap text-[12px] text-[var(--ink-soft)] xl:hidden">{range}</div>
        </div>
        <WeekMeter filled={filled} />
        {extra ? <span className={cn("flex items-center gap-2 sm:w-auto sm:shrink-0", onOpen && "w-full")}>{extra}</span> : null}
      </div>
      {empty ?? <div className="grid grid-cols-2 gap-x-2.5 gap-y-4 sm:gap-x-3.5 md:grid-cols-5">{children}</div>}
    </section>
  );
}

/** Slim hatched strip for a week with nothing planned: one row instead of four empty frames. */
export function EmptyWeekStrip({ days, onClick }: { days: number; onClick?: () => void }) {
  const body = (
    <>
      <span>Пока пусто · {days} {plural(days, "свободный день", "свободных дня", "свободных дней")}</span>
      {onClick ? (
        <span className="grid h-8 w-8 place-items-center rounded-full bg-white/80 text-[var(--ink)] shadow-[var(--shadow-1)] transition-transform duration-300 [transition-timing-function:var(--spring)] group-hover:scale-110">
          <Plus className="h-4 w-4" />
        </span>
      ) : null}
    </>
  );
  const cls = cn("mt-3 flex h-14 w-full items-center justify-between gap-3 rounded-[18px] px-4 text-left text-[13px] text-[var(--ink-soft)] sm:mt-4 sm:h-16 sm:px-5", HATCH);
  return onClick ? (
    <button type="button" onClick={onClick} className={cn(cls, "group transition-colors hover:border-[rgba(18,17,19,.3)] hover:bg-white/50")}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** "Пн 8 дек" + "сегодня" above a day column. */
export function DayLabel({ short, date, today }: { short: string; date: string; today: boolean }) {
  return (
    <div className="mb-2 flex h-[22px] items-center justify-between gap-1 whitespace-nowrap px-0.5 text-[12px] text-[var(--ink-soft)]">
      <span>
        <b className={cn("font-medium text-[var(--ink)]", today && "text-[var(--wine)]")}>{short}</b> {date}
      </span>
      {/* Thin columns: the burgundy day is enough, the pill would lie on the next day. */}
      {today ? <span className="md:hidden xl:inline"><WinePill>сегодня</WinePill></span> : null}
    </div>
  );
}

/** Thin glass plate with the title at the bottom of a cover. `roomRight` leaves space for a button in its corner. */
export function FrostTitle({ title, sub, roomRight = false }: { title: string; sub?: string | null; roomRight?: boolean }) {
  return (
    <div className={cn("frost absolute inset-x-1.5 bottom-1.5 rounded-[14px] py-2 pl-2.5 text-left", roomRight ? "pr-11" : "pr-2.5")}>
      <div className="line-clamp-2 text-[12px] font-medium leading-[1.2] tracking-[-0.01em] text-[var(--ink)] sm:text-[13px]">{title}</div>
      {sub ? <div className="mt-0.5 truncate text-[11px] text-[rgba(18,17,19,.6)]">{sub}</div> : null}
    </div>
  );
}

/** A link the card opens: its Dropbox folder (or another link if that is what was saved). */
export function cardLink(card: PlanCard | null | undefined) {
  const link = card?.link?.trim() || "";
  return /^https?:\/\//i.test(link) ? link : null;
}

/** «нет ссылки»: a card that has nothing to open. Shown on the site only, never in the PDF. */
export function NoLinkPill({ card }: { card: PlanCard }) {
  if (cardLink(card)) return null;
  return <span className="frost rounded-full px-2 py-0.5 text-[10px] font-medium text-[#b8632a]">нет ссылки</span>;
}

export function isDropboxLink(link: string) {
  return /(^|\.)dropbox\.com\//i.test(link.replace(/^https?:\/\//i, ""));
}

/** The Dropbox mark (five rhombi), drawn in currentColor. */
export function DropboxGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="currentColor">
      <path d="M6 1.8 0 5.7l6 3.9 6-3.9-6-3.9Zm12 0-6 3.9 6 3.9 6-3.9-6-3.9ZM0 13.5l6 3.9 6-3.9-6-3.9-6 3.9Zm18-3.9-6 3.9 6 3.9 6-3.9-6-3.9ZM6 18.7l6 3.9 6-3.9-6-3.9-6 3.9Z" />
    </svg>
  );
}

/**
 * «Открыть в Dropbox»: a round Dropbox-blue button that grows into a pill with the words on hover.
 * Always opens a new tab. `size` "sm" sits in a plan cell, "md" next to text.
 */
export function DropboxButton({ link, size = "sm", label = true, className }: { link: string; size?: "sm" | "md"; label?: boolean; className?: string }) {
  const dropbox = isDropboxLink(link);
  const text = dropbox ? "Dropbox" : "Открыть";
  return (
    <a
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
      draggable={false}
      title={dropbox ? "Открыть в Dropbox (новая вкладка)" : "Открыть ссылку (новая вкладка)"}
      aria-label={dropbox ? "Открыть в Dropbox" : "Открыть ссылку"}
      className={cn(
        "group/db inline-flex items-center overflow-hidden rounded-full text-white transition-[transform,box-shadow,padding] duration-500 [transition-timing-function:var(--spring)] hover:-translate-y-0.5 active:scale-95",
        "bg-[linear-gradient(180deg,#2f86ff,#0061fe)] shadow-[0_6px_16px_-6px_rgba(0,97,254,.75),inset_0_1px_0_rgba(255,255,255,.35)] hover:shadow-[0_10px_24px_-8px_rgba(0,97,254,.9),inset_0_1px_0_rgba(255,255,255,.35)]",
        size === "sm" ? "h-8 pl-2 pr-2" : "h-10 pl-3 pr-3.5",
        className
      )}
    >
      {dropbox ? <DropboxGlyph className={size === "sm" ? "h-4 w-4 shrink-0" : "h-[18px] w-[18px] shrink-0"} /> : <ArrowUpRight className={size === "sm" ? "h-4 w-4 shrink-0" : "h-[18px] w-[18px] shrink-0"} />}
      {label ? (
        <span
          className={cn(
            "whitespace-nowrap font-medium transition-[max-width,opacity,margin] duration-500 [transition-timing-function:var(--spring)]",
            size === "sm" ? "max-w-0 text-[12px] opacity-0 group-hover/db:ml-1.5 group-hover/db:max-w-[90px] group-hover/db:opacity-100" : "ml-2 max-w-[120px] text-[14px]"
          )}
        >
          {text} <span aria-hidden>↗</span>
        </span>
      ) : null}
    </a>
  );
}

export function cardMeta(card: PlanCard) {
  return [kindLabel(card), card.project_name, card.room_zone].filter(Boolean).join(" · ");
}

/** Short mark of what it is, for carousels only (a reel needs no mark): «System 016», «Карусель». */
export function kindLabel(card: PlanCard) {
  if (card.kind === "carousel") return `System ${card.number != null ? formatCarouselNumber(card.number) : ""}`.trim();
  if (card.kind === "post") return "Карусель";
  return null;
}

/** Small glass pill in the corner of a cover: what it is and, for System Carousels, «не готова». */
export function KindPill({ card, small = false }: { card: PlanCard; small?: boolean }) {
  const label = kindLabel(card);
  if (!label) return null;
  return (
    <span className={cn("frost inline-flex items-center gap-1 rounded-full font-medium text-[var(--ink)]", small ? "px-1.5 py-[1px] text-[9px]" : "px-2 py-0.5 text-[10px]")}>
      <Layers className={small ? "h-2.5 w-2.5" : "h-3 w-3"} strokeWidth={1.8} />
      {label}
    </span>
  );
}

/** «Опубликован 14 дек», or null while the card is not posted. A trial post is not for everyone, so it is said apart. */
export function publishedText(card: PlanCard | null | undefined) {
  if (!card?.published_at) return null;
  return `${card.status_slug === "trial" ? "Выложен пробно" : card.kind === "reel" ? "Опубликован" : "Опубликована"} ${shortDate(card.published_at)}`.trim();
}

/**
 * A posted card: a small living light, green, or orange for a trial post. "md" is a glass pill like «System 020»
 * with one word, "sm" is the light alone for tiny covers. On the site only, never in the PDF.
 */
export function PublishedLight({ card, size = "md", narrow = false, className }: { card: PlanCard | null | undefined; size?: "sm" | "md"; /** In the five thin columns of a small laptop only the light fits. */ narrow?: boolean; className?: string }) {
  const text = publishedText(card);
  if (!card || !text) return null;
  const trial = card.status_slug === "trial";
  if (size === "sm") return <span role="img" aria-label={text} title={text} data-trial={trial} className={cn("pub-light pub-light-ring", className)} />;
  return (
    <span title={text} className={cn("frost inline-flex min-h-[19px] items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-medium text-[var(--ink)]", narrow && "md:px-1.5 xl:px-2", className)}>
      <i className="pub-light" data-trial={trial} aria-hidden />
      <span className={narrow ? "md:hidden xl:inline" : undefined}>{trial ? "пробно" : card.kind === "reel" ? "опубликован" : "опубликована"}</span>
    </span>
  );
}

/** 1 день, 2 дня, 5 дней */
export function plural(value: number, one: string, few: string, many: string) {
  const mod10 = value % 10;
  const mod100 = value % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}
