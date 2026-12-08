"use client";

import { memo, useEffect, useState, type ReactNode } from "react";
import { CalendarDays, ChevronDown, Clock3, GripVertical, Link2, SlidersHorizontal, Upload, X } from "lucide-react";
import { useCarouselStore } from "@/components/carousels/carousel-context";
import { ATTENTION_COLOR, CarouselCover, CarouselStatusBadge, FlagChip, attentionColor } from "@/components/carousels/carousel-parts";
import { Dot } from "@/components/section-kit";
import { CAROUSEL_FLAGS, CAROUSEL_LINKS, daysInStatus, formatCarouselNumber, formatShortDate, slidesLabel } from "@/lib/carousels";
import { CarouselFlag, CarouselRow } from "@/lib/types";
import { cn } from "@/lib/utils";

export function CarouselStatusSelect({ carousel, className }: { carousel: CarouselRow; className?: string }) {
  const store = useCarouselStore();
  const status = store.statusById.get(carousel.status_id);

  return (
    <label className={cn("relative inline-flex max-w-full items-center", className)} onClick={(event) => event.stopPropagation()}>
      <span className="pointer-events-none absolute left-2.5 flex">
        <Dot color={status?.color || "#94a3b8"} size={7} />
      </span>
      <select
        aria-label="Статус"
        value={carousel.status_id}
        onChange={(event) => store.update(carousel.id, { status_id: event.target.value })}
        className="h-8 max-w-full cursor-pointer appearance-none truncate rounded-full border border-transparent bg-[rgba(16,24,40,.06)] pl-6 pr-7 text-[12px] font-semibold text-[var(--ink)] outline-none transition hover:bg-[rgba(16,24,40,.1)] focus:border-[var(--ink)]"
      >
        {store.statuses.map((item) => (
          <option key={item.id} value={item.id}>
            {item.title}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-[var(--ink-faint)]" />
    </label>
  );
}

function toggleFlag(flags: CarouselFlag[], flag: CarouselFlag) {
  return flags.includes(flag) ? flags.filter((item) => item !== flag) : [...flags, flag];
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
        <QuickLabel>Чего не хватает</QuickLabel>
        {onClose ? (
          <button type="button" aria-label="Закрыть" onClick={onClose} className="-mr-1 flex h-7 w-7 items-center justify-center rounded-full text-[var(--ink-faint)] hover:text-[var(--ink)]">
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {CAROUSEL_FLAGS.map((flag) => (
          <FlagChip key={flag.value} flag={flag.value} active={carousel.flags.includes(flag.value)} onClick={() => store.update(carousel.id, { flags: toggleFlag(carousel.flags, flag.value) })} />
        ))}
      </div>

      <QuickLabel>Обложка</QuickLabel>
      <div className="flex gap-2">
        <input value={cover} onChange={(event) => setCover(event.target.value)} onBlur={() => saveText("cover_url", cover)} onKeyDown={blurOnEnter} placeholder="Ссылка из Dropbox" className="field h-10 text-[13px]" />
        <label className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--hair-strong)] bg-white px-3.5 text-[13px] font-semibold text-[var(--ink)] hover:border-[var(--ink-soft)]" title="Загрузить с устройства">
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
            className="field h-10 text-[13px]"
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
    <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--ink-faint)]", className)}>
      {slides ? <span>{slides}</span> : null}
      {carousel.publish_on ? (
        <span className="inline-flex items-center gap-1" title="План публикации">
          <CalendarDays className="h-3.5 w-3.5" />
          {formatShortDate(carousel.publish_on)}
        </span>
      ) : null}
      <span className="inline-flex items-center gap-1" title="Дней в этом статусе" style={days > 7 ? { color: ATTENTION_COLOR } : undefined}>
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

export const CarouselCard = memo(function CarouselCard({ carousel, dragHandle, dragging = false }: { carousel: CarouselRow; dragHandle?: ReactNode; dragging?: boolean }) {
  const store = useCarouselStore();
  const [quickOpen, setQuickOpen] = useState(false);
  const status = store.statusById.get(carousel.status_id);
  const attention = attentionColor(carousel.flags);
  const dimmed = carousel.is_archived || carousel.is_hidden;

  return (
    <article
      className={cn(
        "relative flex flex-col rounded-[24px] bg-white p-2 shadow-[0_1px_2px_rgba(16,24,40,.04),0_6px_20px_rgba(16,24,40,.05)] transition-shadow duration-150",
        dragging ? "rotate-[1.5deg] shadow-[0_18px_50px_rgba(16,24,40,.18)]" : "hover:shadow-[0_2px_4px_rgba(16,24,40,.05),0_16px_40px_rgba(16,24,40,.09)]"
      )}
      style={{ outline: attention ? `2px solid ${attention}` : undefined, outlineOffset: -2, opacity: dimmed ? 0.6 : 1 }}
    >
      <button type="button" className="relative block w-full text-left" onClick={() => store.open(carousel)} aria-label={`Открыть ${carousel.title}`}>
        <CarouselCover src={carousel.cover_url} alt={carousel.title} className="aspect-[4/5] rounded-[18px]" />
        {dimmed ? (
          <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-bold text-[var(--ink-soft)]">{carousel.is_archived ? "в архиве" : "скрыта"}</span>
        ) : null}
      </button>
      {dragHandle ? <div className="absolute right-3.5 top-3.5">{dragHandle}</div> : null}

      <div className="space-y-2.5 px-1.5 pb-1.5 pt-3">
        <div className="flex items-start gap-2">
          <button type="button" className="min-w-0 flex-1 text-left" onClick={() => store.open(carousel)}>
            <div className="flex items-baseline gap-2">
              <span className="text-[22px] font-bold leading-none tracking-[-0.04em] tabular-nums text-[var(--ink)]">{formatCarouselNumber(carousel.number)}</span>
              <span className="truncate text-[14px] font-bold text-[var(--ink)]" title={carousel.title}>
                {carousel.title}
              </span>
            </div>
            {carousel.project ? <div className="mt-1 truncate text-[12px] text-[var(--ink-soft)]">{carousel.project}</div> : null}
          </button>
          {store.editable ? (
            <button
              type="button"
              aria-label="Быстрая правка"
              aria-expanded={quickOpen}
              title="Отметки, обложка, ссылки"
              onClick={() => setQuickOpen((value) => !value)}
              className="-mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition hover:bg-[rgba(29,30,32,.06)]"
              style={{ color: quickOpen ? "var(--ink)" : "var(--ink-faint)" }}
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        <div>{store.editable ? <CarouselStatusSelect carousel={carousel} /> : <CarouselStatusBadge status={status} />}</div>

        {carousel.flags.length ? (
          <div className="flex flex-wrap gap-1.5">
            {carousel.flags.map((flag) => (
              <FlagChip
                key={flag}
                flag={flag}
                title={store.editable ? "Нажми, чтобы снять отметку" : undefined}
                onClick={store.editable ? () => store.update(carousel.id, { flags: carousel.flags.filter((item) => item !== flag) }) : undefined}
              />
            ))}
          </div>
        ) : null}

        <CarouselMeta carousel={carousel} />
      </div>

      {store.editable && quickOpen ? <CarouselQuickEdit carousel={carousel} onClose={() => setQuickOpen(false)} className="mt-1 border-t border-[var(--hair)] px-1.5 pb-1.5 pt-3" /> : null}
    </article>
  );
});

export function DragHandle(props: React.HTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label="Перетащить в другую колонку"
      title="Перетащи в другую колонку, чтобы сменить статус"
      className="flex h-8 w-8 cursor-grab touch-none items-center justify-center rounded-full bg-white/90 text-[var(--ink-soft)] shadow-sm transition hover:text-[var(--ink)] active:cursor-grabbing"
      {...props}
    >
      <GripVertical className="h-4 w-4" />
    </button>
  );
}
