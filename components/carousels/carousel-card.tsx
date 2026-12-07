"use client";

import { useEffect, useState, type ReactNode } from "react";
import { CalendarDays, Clock3, GripVertical, Link2, MoreHorizontal, Upload, X } from "lucide-react";
import { useCarouselStore } from "@/components/carousels/carousel-context";
import { CarouselCover, CarouselStatusBadge, FlagChip, attentionStyle } from "@/components/carousels/carousel-parts";
import { Input } from "@/components/ui/input";
import { CAROUSEL_FLAGS, CAROUSEL_LINKS, daysInStatus, formatCarouselNumber, formatShortDate, slidesLabel } from "@/lib/carousels";
import { CarouselFlag, CarouselRow } from "@/lib/types";
import { cn } from "@/lib/utils";

export function CarouselStatusSelect({ carousel, className }: { carousel: CarouselRow; className?: string }) {
  const store = useCarouselStore();
  const status = store.statusById.get(carousel.status_id);
  const color = status?.color || "#94a3b8";

  return (
    <label className={cn("relative inline-flex max-w-full items-center", className)} onClick={(event) => event.stopPropagation()}>
      <span className="pointer-events-none absolute left-2.5 h-2 w-2 rounded-full" style={{ background: color, boxShadow: `0 0 10px ${color}` }} />
      <select
        aria-label="Статус"
        value={carousel.status_id}
        onChange={(event) => store.update(carousel.id, { status_id: event.target.value })}
        className="h-8 max-w-full cursor-pointer appearance-none truncate rounded-full border pl-6 pr-3 text-xs font-medium outline-none transition focus:ring-4 focus:ring-[var(--theme-input-ring)]"
        style={{
          borderColor: `${color}66`,
          background: `color-mix(in srgb, ${color} 14%, var(--theme-surface-strong))`,
          color: "var(--theme-text)"
        }}
      >
        {store.statuses.map((item) => (
          <option key={item.id} value={item.id}>
            {item.title}
          </option>
        ))}
      </select>
    </label>
  );
}

function toggleFlag(flags: CarouselFlag[], flag: CarouselFlag) {
  return flags.includes(flag) ? flags.filter((item) => item !== flag) : [...flags, flag];
}

// Small inline panel: flags, cover and links without opening the big editor.
export function CarouselQuickEdit({ carousel, onClose }: { carousel: CarouselRow; onClose?: () => void }) {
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

  return (
    <div
      className="space-y-3 rounded-[20px] border p-3"
      style={{ borderColor: "var(--theme-border)", background: "var(--theme-surface-soft)" }}
      onClick={(event) => event.stopPropagation()}
    >
      <div className="flex items-center justify-between">
        <div className="text-[11px] uppercase tracking-[0.18em]" style={{ color: "var(--theme-text-muted)" }}>
          Чего не хватает
        </div>
        {onClose ? (
          <button type="button" aria-label="Закрыть" onClick={onClose} className="rounded-full p-1 transition hover:bg-[var(--theme-surface-strong)]" style={{ color: "var(--theme-text-muted)" }}>
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {CAROUSEL_FLAGS.map((flag) => (
          <FlagChip
            key={flag.value}
            flag={flag.value}
            active={carousel.flags.includes(flag.value)}
            onClick={() => store.update(carousel.id, { flags: toggleFlag(carousel.flags, flag.value) })}
          />
        ))}
      </div>

      <div className="text-[11px] uppercase tracking-[0.18em]" style={{ color: "var(--theme-text-muted)" }}>
        Обложка
      </div>
      <div className="flex gap-2">
        <Input
          value={cover}
          onChange={(event) => setCover(event.target.value)}
          onBlur={() => saveText("cover_url", cover)}
          onKeyDown={(event) => event.key === "Enter" && (event.currentTarget as HTMLInputElement).blur()}
          placeholder="Ссылка на файл в Dropbox"
          className="h-9 text-xs"
        />
        <label
          className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-2xl border px-3 text-xs transition hover:bg-[var(--theme-surface-strong)]"
          style={{ borderColor: "var(--theme-border)", background: "var(--theme-surface)", color: "var(--theme-text)" }}
          title="Загрузить с компьютера"
        >
          <Upload className="h-3.5 w-3.5" />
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

      <div className="text-[11px] uppercase tracking-[0.18em]" style={{ color: "var(--theme-text-muted)" }}>
        Ссылки
      </div>
      <div className="grid gap-2">
        {CAROUSEL_LINKS.map((link) => (
          <Input
            key={link.key}
            value={links[link.key]}
            onChange={(event) => setLinks((current) => ({ ...current, [link.key]: event.target.value }))}
            onBlur={() => saveText(link.key, links[link.key])}
            onKeyDown={(event) => event.key === "Enter" && (event.currentTarget as HTMLInputElement).blur()}
            placeholder={link.short}
            className="h-9 text-xs"
          />
        ))}
      </div>
    </div>
  );
}

export function CarouselCard({
  carousel,
  dragHandle,
  dragging = false,
  compact = false
}: {
  carousel: CarouselRow;
  dragHandle?: ReactNode;
  dragging?: boolean;
  compact?: boolean;
}) {
  const store = useCarouselStore();
  const [quickOpen, setQuickOpen] = useState(false);
  const status = store.statusById.get(carousel.status_id);
  const days = daysInStatus(carousel, store.now);
  const slides = slidesLabel(carousel);
  const linkCount = CAROUSEL_LINKS.filter((link) => carousel[link.key]).length;

  return (
    <article
      className={cn(
        "group relative flex flex-col gap-3 rounded-[26px] border p-3 backdrop-blur-xl transition duration-200",
        dragging ? "rotate-[1.5deg] scale-[1.02] opacity-90" : "hover:-translate-y-0.5",
        carousel.is_archived || carousel.is_hidden ? "opacity-60" : ""
      )}
      style={{ background: "var(--theme-surface)", ...attentionStyle(carousel.flags) }}
    >
      <button type="button" className="relative block w-full text-left" onClick={() => store.open(carousel)} aria-label={`Открыть ${carousel.title}`}>
        <CarouselCover key={carousel.cover_url || "none"} src={carousel.cover_url} alt={carousel.title} className={compact ? "aspect-[4/5] max-h-40" : "aspect-[4/5]"} />
        {carousel.is_hidden || carousel.is_archived ? (
          <span className="absolute left-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-white" style={{ background: "rgba(0,0,0,.55)" }}>
            {carousel.is_archived ? "в архиве" : "скрыта"}
          </span>
        ) : null}
      </button>
      {dragHandle ? <div className="absolute right-5 top-5">{dragHandle}</div> : null}

      <div className="flex items-start justify-between gap-2 px-1">
        <div className="min-w-0">
          <div className="text-3xl font-semibold leading-none tracking-tight tabular-nums" style={{ color: "var(--theme-text)" }}>
            {formatCarouselNumber(carousel.number)}
          </div>
          <div className="mt-1.5 truncate text-sm font-medium" style={{ color: "var(--theme-text)" }} title={carousel.title}>
            {carousel.title}
          </div>
          {carousel.project ? (
            <div className="truncate text-xs" style={{ color: "var(--theme-text-muted)" }}>
              {carousel.project}
            </div>
          ) : null}
        </div>
        {store.editable ? (
          <button
            type="button"
            aria-label="Быстрая правка"
            title="Быстрая правка: отметки, обложка, ссылки"
            onClick={() => setQuickOpen((value) => !value)}
            className="shrink-0 rounded-full border p-1.5 transition hover:bg-[var(--theme-surface-strong)]"
            style={{ borderColor: "var(--theme-border)", color: quickOpen ? "var(--theme-text)" : "var(--theme-text-muted)" }}
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      <div className="px-1">{store.editable ? <CarouselStatusSelect carousel={carousel} /> : <CarouselStatusBadge status={status} />}</div>

      {carousel.flags.length ? (
        <div className="flex flex-wrap gap-1.5 px-1">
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

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-xs" style={{ color: "var(--theme-text-muted)" }}>
        {slides ? <span>{slides}</span> : null}
        {carousel.publish_on ? (
          <span className="inline-flex items-center gap-1">
            <CalendarDays className="h-3.5 w-3.5" />
            {formatShortDate(carousel.publish_on)}
          </span>
        ) : null}
        <span className="inline-flex items-center gap-1" title="Дней в текущем статусе">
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

      {store.editable && quickOpen ? <CarouselQuickEdit carousel={carousel} onClose={() => setQuickOpen(false)} /> : null}
    </article>
  );
}

export function DragHandle(props: React.HTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label="Перетащить в другую колонку"
      title="Перетащи в другую колонку, чтобы сменить статус"
      className="cursor-grab touch-none rounded-full p-1.5 text-white opacity-80 backdrop-blur transition hover:opacity-100 active:cursor-grabbing"
      style={{ background: "rgba(0,0,0,.45)" }}
      {...props}
    >
      <GripVertical className="h-4 w-4" />
    </button>
  );
}
