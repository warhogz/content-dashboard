"use client";

import { memo, useState } from "react";
import { Check, Download, EyeOff, ImageOff, Pin } from "lucide-react";
import { resolveCardPreviewUrl } from "@/lib/dropbox-links";
import { downloadUrl, reelStateMeta, shortDate, stateDate, type ReelState } from "@/lib/reels";
import { cn } from "@/lib/utils";
import type { ContentCard } from "@/lib/types";

export function ReelCover({
  src,
  alt,
  size = "grid",
  className
}: {
  src: string | null | undefined;
  alt: string;
  size?: "grid" | "full";
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const url = src ? resolveCardPreviewUrl(src, size === "grid" ? { variant: "canvas-512" } : undefined) : null;

  return (
    <div className={cn("relative overflow-hidden bg-[var(--paper-deep)]", className)}>
      {url && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt={alt}
          loading={size === "grid" ? "lazy" : "eager"}
          decoding="async"
          draggable={false}
          onError={() => setFailed(true)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 grid place-items-center text-[var(--ink-faint)]">
          <ImageOff className="h-6 w-6" strokeWidth={1.5} />
        </div>
      )}
    </div>
  );
}

export function StateDot({ state }: { state: ReelState }) {
  return <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: reelStateMeta(state).color }} />;
}

export function PublishButton({
  published,
  onToggle,
  compact
}: {
  published: boolean;
  onToggle: () => void;
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={published}
      className={cn(
        "inline-flex h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-2.5 text-[13px] font-bold transition active:scale-[0.97]",
        published ? "bg-[var(--state-published)] text-white" : "border border-[var(--hair-strong)] bg-white text-[var(--ink)] hover:border-[var(--ink)]"
      )}
    >
      <span className={cn("grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full", published ? "bg-white/25" : "border-[1.5px] border-[var(--ink-faint)]")}>
        {published ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
      </span>
      <span className="truncate">{published ? "Опубликован" : compact ? "Опубликовать" : "Отметить опубликованным"}</span>
    </button>
  );
}

function ReelCardBase({
  card,
  state,
  isNew,
  editable,
  onOpen,
  onTogglePublished
}: {
  card: ContentCard;
  state: ReelState;
  isNew: boolean;
  editable: boolean;
  onOpen: (card: ContentCard) => void;
  onTogglePublished: (card: ContentCard) => void;
}) {
  const meta = reelStateMeta(state);
  const published = Boolean(card.published_at);
  const download = downloadUrl(card.link);
  const since = shortDate(stateDate(card));

  return (
    <article className="group relative flex min-w-0 flex-col">
      <button type="button" onClick={() => onOpen(card)} className="relative block w-full overflow-hidden rounded-2xl text-left">
        <ReelCover src={card.thumbnail_url} alt={card.title} className="aspect-[3/4] w-full transition duration-300 group-hover:scale-[1.015]" />
        <div className="pointer-events-none absolute left-2 right-12 top-2 flex items-start gap-2">
          <div className="flex flex-wrap gap-1">
            {isNew ? <span className="rounded-full bg-[var(--burgundy)] px-2 py-0.5 text-[11px] font-bold text-white">Новый</span> : null}
            {editable && card.is_pinned ? (
              <span className="grid h-6 w-6 place-items-center rounded-full bg-white/90 text-[var(--ink)]">
                <Pin className="h-3.5 w-3.5" />
              </span>
            ) : null}
            {editable && card.is_hidden ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-bold text-[var(--ink-soft)]">
                <EyeOff className="h-3 w-3" /> скрыт
              </span>
            ) : null}
          </div>
        </div>
      </button>
      {download ? (
        <a
          href={download}
          className="absolute right-2 top-2 grid h-9 w-9 place-items-center rounded-full bg-white/95 text-[var(--ink)] shadow-sm transition hover:bg-white active:scale-95"
          title="Скачать видео"
          aria-label="Скачать видео"
        >
          <Download className="h-[18px] w-[18px]" />
        </a>
      ) : null}

      <div className="mt-2.5 min-w-0 px-0.5">
        <button type="button" onClick={() => onOpen(card)} className="line-clamp-2 text-left text-[14px] font-bold leading-snug text-[var(--ink)]">
          {card.title}
        </button>
        <div className="mt-1 flex items-center gap-1.5 text-[12px] text-[var(--ink-soft)]">
          <StateDot state={state} />
          <span className="truncate">
            {meta.short}
            {since ? ` · ${since}` : ""}
          </span>
        </div>
      </div>

      {state !== "trash" ? (
        <div className="mt-2.5 flex">
          <PublishButton compact published={published} onToggle={() => onTogglePublished(card)} />
        </div>
      ) : null}
    </article>
  );
}

export const ReelCard = memo(ReelCardBase);
