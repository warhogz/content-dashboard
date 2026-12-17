"use client";

import { PlanBadge } from "@/components/plan-badge";
import { memo, useEffect, useState, type ReactNode } from "react";
import { CalendarDays, Check, ChevronDown, Clock3, EyeOff, GripVertical, Link2, SlidersHorizontal, Upload, X } from "lucide-react";
import { useCarouselPick, useCarouselStore } from "@/components/carousels/carousel-context";
import { ATTENTION_COLOR, CarouselCover, FlagPicker, StatusDot, attentionColor } from "@/components/carousels/carousel-parts";
import { CAROUSEL_LINKS, STUCK_AFTER_DAYS, daysInStatus, flagMeta, formatCarouselNumber, formatShortDate, shownFlags, slidesLabel } from "@/lib/carousels";
import { CarouselFlag, CarouselRow } from "@/lib/types";
import { cn } from "@/lib/utils";

export function CarouselStatusSelect({ carousel, className }: { carousel: CarouselRow; className?: string }) {
  const store = useCarouselStore();
  const status = store.statusById.get(carousel.status_id);

  return (
    <label className={cn("relative inline-flex max-w-full items-center", className)} onClick={(event) => event.stopPropagation()}>
      <span className="pointer-events-none absolute left-3 flex">
        <StatusDot color={status?.color || "#a6a2a3"} size={7} />
      </span>
      <select
        aria-label="Статус"
        value={carousel.status_id}
        onChange={(event) => store.update(carousel.id, { status_id: event.target.value })}
        className="h-10 max-w-full cursor-pointer appearance-none truncate rounded-full bg-white/85 pl-7 pr-8 text-[16px] font-medium sm:h-9 sm:text-[13px] text-[var(--ink)] shadow-[inset_0_0_0_1px_var(--hair)] outline-none transition hover:bg-white focus-visible:shadow-[inset_0_0_0_1px_rgba(143,58,80,.45),0_0_0_4px_rgba(143,58,80,.1)]"
      >
        {store.statuses.map((item) => (
          <option key={item.id} value={item.id}>
            {item.title}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-[var(--ink-faint)]" />
    </label>
  );
}

function QuickLabel({ children }: { children: ReactNode }) {
  return <div className="eyebrow">{children}</div>;
}

// Inline panel: marks, cover and links without opening the full editor.
export function CarouselQuickEdit({ carousel, onClose, className }: { carousel: CarouselRow; onClose?: () => void; className?: string }) {
  const store = useCarouselStore();
  const [cover, setCover] = useState(carousel.cover_url || "");
  const [links, setLinks] = useState(() => Object.fromEntries(CAROUSEL_LINKS.map((link) => [link.key, carousel[link.key] || ""])) as Record<string, string>);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    setCover(carousel.cover_url || "");
    setLinks(Object.fromEntries(CAROUSEL_LINKS.map((link) => [link.key, carousel[link.key] || ""])));
  }, [carousel]);

  const saveText = (key: "cover_url" | (typeof CAROUSEL_LINKS)[number]["key"], value: string) => {
    if ((carousel[key] || "") === value.trim()) return;
    store.update(carousel.id, { [key]: value });
  };

  const blurOnEnter = (event: React.KeyboardEvent<HTMLInputElement>) => event.key === "Enter" && event.currentTarget.blur();

  return (
    <div className={cn("space-y-3", className)} onClick={(event) => event.stopPropagation()}>
      <div className="flex items-center justify-between">
        <QuickLabel>Плашки: чего ждём</QuickLabel>
        {onClose ? (
          <button type="button" aria-label="Закрыть" onClick={onClose} className="-mr-1 grid h-8 w-8 place-items-center rounded-full bg-[rgba(18,17,19,.05)] text-[var(--ink-soft)] transition hover:text-[var(--ink)] active:scale-90">
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>
      <FlagPicker flags={carousel.flags} known={store.labels} onChange={(flags: CarouselFlag[]) => store.update(carousel.id, { flags })} />

      <QuickLabel>Обложка</QuickLabel>
      <div className="flex gap-2">
        <input value={cover} onChange={(event) => setCover(event.target.value)} onBlur={() => saveText("cover_url", cover)} onKeyDown={blurOnEnter} placeholder="Ссылка из Dropbox" className="field h-11 rounded-[12px] !text-[16px] sm:h-10 sm:!text-[13px]" />
        <label className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-[12px] bg-white px-3.5 sm:h-10 text-[13px] font-medium text-[var(--ink)] shadow-[inset_0_0_0_1px_var(--hair)] transition hover:shadow-[inset_0_0_0_1px_var(--hair-strong)]" title="Загрузить с устройства">
          <Upload className="h-4 w-4" />
          {uploading ? "…" : "Файл"}
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              setUploading(true);
              const url = await store.uploadImage(file);
              setUploading(false);
              if (url) {
                setCover(url);
                store.update(carousel.id, { cover_url: url });
              }
            }}
          />
        </label>
      </div>

      <QuickLabel>Ссылки</QuickLabel>
      <div className="grid gap-2">
        {CAROUSEL_LINKS.map((link) => (
          <input
            key={link.key}
            value={links[link.key]}
            onChange={(event) => setLinks((current) => ({ ...current, [link.key]: event.target.value }))}
            onBlur={() => saveText(link.key, links[link.key])}
            onKeyDown={blurOnEnter}
            placeholder={link.short}
            className="field h-11 rounded-[12px] !text-[16px] sm:h-10 sm:!text-[13px]"
          />
        ))}
      </div>
    </div>
  );
}

export function CarouselMeta({ carousel, className }: { carousel: CarouselRow; className?: string }) {
  const store = useCarouselStore();
  const days = daysInStatus(carousel, store.now);
  const slides = slidesLabel(carousel);
  const linkCount = CAROUSEL_LINKS.filter((link) => carousel[link.key]).length;

  return (
    <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--ink-soft)]", className)}>
      {slides ? <span>{slides}</span> : null}
      {carousel.publish_on ? (
        <span className="inline-flex items-center gap-1" title="План публикации">
          <CalendarDays className="h-3.5 w-3.5" />
          {formatShortDate(carousel.publish_on)}
        </span>
      ) : null}
      <span className="inline-flex items-center gap-1" title="Дней в этом статусе" style={days > STUCK_AFTER_DAYS ? { color: ATTENTION_COLOR } : undefined}>
        <Clock3 className="h-3.5 w-3.5" />
        {days} дн.
      </span>
      {linkCount ? (
        <span className="inline-flex items-center gap-1" title="Заполнено ссылок">
          <Link2 className="h-3.5 w-3.5" />
          {linkCount}
        </span>
      ) : null}
    </div>
  );
}

function CarouselCardBase({ carousel, dragHandle, dragging = false, index = 0 }: { carousel: CarouselRow; dragHandle?: ReactNode; dragging?: boolean; index?: number }) {
  const store = useCarouselStore();
  const pick = useCarouselPick();
  const [quickOpen, setQuickOpen] = useState(false);
  const attention = attentionColor(carousel.flags);
  const dimmed = carousel.is_archived || carousel.is_hidden;
  const picked = pick.picked.has(carousel.id);
  const picking = pick.picking;
  const days = daysInStatus(carousel, store.now);
  const stuck = days > STUCK_AFTER_DAYS;
  const urgent = carousel.flags.includes("urgent");
  const otherFlags = shownFlags(carousel.flags).filter((flag) => flag !== "urgent");
  const slides = carousel.slides_count ? `${carousel.slides_count} сл.` : "";

  const ring = picked
    ? "0 0 0 3px var(--bg),0 0 0 5.5px var(--wine-2),var(--shadow-2)"
    : attention
      ? `0 0 0 2px var(--bg),0 0 0 4px ${attention},var(--shadow-1)`
      : undefined;

  return (
    <div className={cn("min-w-0", !dragging && "rv")} style={{ "--i": Math.min(index, 12) + 4 } as React.CSSProperties}>
      <article
        className={cn(
          "group relative aspect-[4/5.4] cursor-pointer overflow-hidden rounded-[22px] bg-[var(--paper-deep)] shadow-[var(--shadow-1)] transition-[transform,box-shadow,opacity] duration-500 [transition-timing-function:var(--spring)] sm:aspect-[4/5] sm:rounded-[26px]",
          dragging ? "rotate-[2deg] scale-[1.02] shadow-[0_30px_60px_-20px_rgba(18,17,19,.45)]" : picked ? "scale-[.965]" : "hover:-translate-y-1 hover:shadow-[var(--shadow-2)]"
        )}
        style={{ boxShadow: dragging ? undefined : ring, opacity: dimmed && !picked ? 0.62 : 1 }}
        onClick={() => (picking ? pick.toggle(carousel.id) : store.open(carousel))}
      >
        <CarouselCover
          small
          src={carousel.cover_url}
          alt={carousel.title}
          className="absolute inset-0"
          imgClassName={cn("transition-[transform,filter,opacity] duration-[900ms] [transition-timing-function:var(--ease)] group-hover:scale-[1.05]", picked && "brightness-[.92] saturate-[.85]")}
        />
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,.18),transparent_28%,transparent_60%,rgba(0,0,0,.22))]" />

        <div className="absolute inset-x-2 top-2 flex items-start gap-1.5 sm:inset-x-2.5 sm:top-2.5">
          <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
            {urgent ? (
              <span className="inline-flex h-6 items-center rounded-full bg-[linear-gradient(135deg,#c93a44,#e0626a)] px-2.5 text-[11px] font-medium text-white shadow-[0_6px_14px_-6px_rgba(201,58,68,.7)] sm:h-[26px] sm:text-[12px]">срочно</span>
            ) : null}
            {/* Labels («ждём текст от Ксюши»): each on its own line, up to three, the rest as «+N». */}
            {otherFlags.slice(0, 3).map((flag) => (
              <span key={flag} className="frost flex min-h-6 w-fit max-w-full items-center gap-1.5 rounded-[13px] px-2 py-[3px] text-[11px] font-medium leading-[1.2] sm:min-h-[26px] sm:px-2.5 sm:text-[12px]" title={flagMeta(flag).label}>
                <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: flagMeta(flag).color }} />
                <span className="line-clamp-2 min-w-0">{flagMeta(flag).label}</span>
              </span>
            ))}
            {otherFlags.length > 3 ? (
              <span className="frost flex h-6 w-fit items-center rounded-full px-2 text-[11px] font-medium text-[var(--ink-soft)] sm:h-[26px] sm:text-[12px]" title={otherFlags.slice(3).map((flag) => flagMeta(flag).label).join(", ")}>
                +{otherFlags.length - 3}
              </span>
            ) : null}
            <PlanBadge place={store.planned?.get(carousel.id)} published={Boolean(carousel.published_at) || store.statusById.get(carousel.status_id)?.slug === "published"} />
            {carousel.publish_on && !carousel.published_at ? (
              <span className="frost hidden h-[26px] items-center gap-1 rounded-full px-2.5 text-[12px] font-medium sm:inline-flex" title="План публикации">
                <CalendarDays className="h-3 w-3" />
                {formatShortDate(carousel.publish_on)}
              </span>
            ) : null}
            {dimmed && store.editable ? (
              <span className="frost inline-flex h-6 items-center gap-1 rounded-full px-2 text-[11px] font-medium sm:h-[26px]">
                <EyeOff className="h-3 w-3" /> {carousel.is_archived ? "архив" : "скрыта"}
              </span>
            ) : null}
          </div>

          {dragHandle && !picking ? <div className="shrink-0 transition-opacity duration-300 [@media(hover:hover)]:opacity-0 group-hover:opacity-100 focus-within:opacity-100">{dragHandle}</div> : null}
          {store.editable && !picking ? (
            <button
              type="button"
              aria-label="Быстрая правка"
              aria-expanded={quickOpen}
              title="Отметки, обложка, ссылки"
              onClick={(event) => {
                event.stopPropagation();
                setQuickOpen((value) => !value);
              }}
              className={cn(
                "hidden h-8 w-8 shrink-0 place-items-center rounded-full transition-all duration-300 [transition-timing-function:var(--spring)] active:scale-90 sm:grid",
                quickOpen ? "bg-[var(--ink)] text-white" : "frost text-[var(--ink)] [@media(hover:hover)]:opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
              )}
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              pick.toggle(carousel.id);
            }}
            aria-pressed={picked}
            aria-label={picked ? "Убрать из выбора" : "Выбрать для PDF"}
            title={picked ? "Убрать из выбора" : "Выбрать для PDF"}
            className={cn(
              "grid h-7 w-7 shrink-0 place-items-center rounded-full backdrop-blur-[10px] transition-all duration-300 [transition-timing-function:var(--spring)] sm:h-8 sm:w-8",
              picked ? "wine" : "bg-white/20 shadow-[inset_0_0_0_1.6px_rgba(255,255,255,.95),0_4px_12px_-4px_rgba(0,0,0,.35)] hover:bg-white/40",
              !picked && !picking && "[@media(hover:hover)]:opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
            )}
          >
            <Check className={cn("h-[15px] w-[15px] transition-transform duration-300 [transition-timing-function:var(--spring)]", picked ? "scale-100" : "scale-0")} strokeWidth={3} />
          </button>
        </div>

        {/* Phone: title on its own line (two lines max), project + number below.
            Computer: big number on the left, title and details next to it. */}
        <div className="frost absolute inset-x-1.5 bottom-1.5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 rounded-[16px] px-2.5 pb-2 pt-2.5 sm:inset-x-2 sm:bottom-2 sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-x-3 sm:gap-y-0.5 sm:rounded-[20px] sm:py-2.5 sm:pl-3.5 sm:pr-3">
          <span className="num col-start-2 row-start-2 text-[13px] leading-none tabular-nums tracking-[-0.03em] text-[var(--ink-soft)] sm:col-start-1 sm:row-span-2 sm:row-start-1 sm:text-[28px] sm:tracking-[-0.05em] sm:text-[var(--ink)]">
            <span className="sm:hidden">№</span>
            {formatCarouselNumber(carousel.number)}
          </span>
          <div className="col-span-2 row-start-1 line-clamp-2 text-[13.5px] font-medium leading-[1.2] tracking-[-0.02em] sm:col-span-1 sm:col-start-2 sm:line-clamp-1 sm:text-[15px] sm:leading-tight" title={carousel.title}>
            {carousel.title}
          </div>
          <div className="col-start-1 row-start-2 flex min-w-0 items-center gap-1 text-[11px] text-[var(--ink-soft)] sm:col-start-2 sm:text-[12px]">
            {/* On a phone only the project is shown, and the days only when the carousel is stuck. */}
            {carousel.project ? <span className="truncate">{carousel.project}</span> : null}
            {slides ? <span className="hidden shrink-0 sm:inline">{carousel.project ? "· " : ""}{slides}</span> : null}
            {carousel.project || slides ? <span aria-hidden className={cn("shrink-0", !(stuck && carousel.project) && "hidden sm:inline")}>·</span> : null}
            <span className={cn("shrink-0 tabular-nums", !stuck && "hidden sm:inline")} style={stuck ? { color: ATTENTION_COLOR, fontWeight: 500 } : undefined} title="Дней в этом статусе">
              {days} дн.
            </span>
            {!carousel.project && !stuck ? <span className="sm:hidden">{slides || " "}</span> : null}
          </div>
        </div>
      </article>

      {store.editable && quickOpen && !picking ? (
        <CarouselQuickEdit carousel={carousel} onClose={() => setQuickOpen(false)} className="glass noise mt-2 rounded-[22px] p-3.5 [animation:popIn_.35s_var(--spring)_both]" />
      ) : null}
    </div>
  );
}

export const CarouselCard = memo(CarouselCardBase);

export function DragHandle(props: React.HTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label="Перетащить в другую колонку"
      title="Перетащи в другую колонку, чтобы сменить статус"
      onClick={(event) => event.stopPropagation()}
      className="frost grid h-[30px] w-[30px] cursor-grab touch-none place-items-center rounded-full text-[var(--ink)] transition active:cursor-grabbing sm:h-8 sm:w-8"
      {...props}
    >
      <GripVertical className="h-4 w-4" />
    </button>
  );
}
