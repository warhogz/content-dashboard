"use client";

import { memo, useState } from "react";
import { ArrowDownToLine, Check, EyeOff, ImageOff, Pin } from "lucide-react";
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
  publishedAt,
  onToggle,
  size = "md"
}: {
  published: boolean;
  publishedAt?: string | null;
  onToggle: () => void;
  size?: "md" | "lg";
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={published}
      className={cn(
        "inline-flex w-full min-w-0 items-center justify-center gap-2 rounded-full px-3 font-medium transition active:scale-[0.98]",
        size === "lg" ? "h-12 text-[15px]" : "h-10 text-[13px]",
        published ? "bg-[var(--ink)] text-white" : "bg-[#f1f2f3] text-[var(--ink)] hover:bg-[#e8eaec]"
      )}
    >
      <span className={cn("grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full", published ? "bg-[var(--lime)] text-[var(--ink)]" : "border-[1.5px] border-[var(--ink-faint)]")}>
        {published ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
      </span>
      <span className="truncate">
        {published ? (size === "lg" && publishedAt ? `Опубликован ${shortDate(publishedAt)}` : "Опубликован") : "Опубликовать"}
      </span>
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
    <article className="panel group relative flex min-w-0 flex-col p-2 transition-shadow hover:shadow-[var(--theme-shadow-hover)]">
      <button type="button" onClick={() => onOpen(card)} className="relative block w-full overflow-hidden rounded-[20px] text-left">
        <ReelCover src={card.thumbnail_url} alt={card.title} className="aspect-[4/5] w-full transition duration-500 group-hover:scale-[1.02]" />
        <div className="pointer-events-none absolute left-2 right-12 top-2 flex flex-wrap items-start gap-1.5">
          {isNew ? <span className="rounded-full bg-[var(--lime)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink)]">Новый</span> : null}
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/85 px-2.5 py-1 text-[11px] font-medium text-[var(--ink)]">
            <StateDot state={state} />
            {meta.short}
          </span>
          {editable && card.is_pinned ? (
            <span className="grid h-[22px] w-[22px] place-items-center rounded-full bg-white/85">
              <Pin className="h-3 w-3" />
            </span>
          ) : null}
          {editable && card.is_hidden ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-white/85 px-2 py-1 text-[11px] font-medium text-[var(--ink-soft)]">
              <EyeOff className="h-3 w-3" /> скрыт
            </span>
          ) : null}
        </div>
      </button>
      {download ? (
        <a href={download} className="icon-btn absolute right-4 top-4 h-9 w-9 border-0 bg-white/90 shadow-sm" title="Скачать видео" aria-label="Скачать видео">
          <ArrowDownToLine className="h-4 w-4" />
        </a>
      ) : null}

      <div className="min-w-0 px-2 pb-1 pt-3">
        <button type="button" onClick={() => onOpen(card)} className="line-clamp-1 w-full text-left text-[15px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
          {card.title}
        </button>
        <div className="mt-0.5 truncate text-[12px] text-[var(--ink-faint)]">
          {card.project_name ? `${card.project_name} · ` : ""}
          {since ? `с ${since}` : ""}
        </div>
      </div>

      {state !== "trash" ? (
        <div className="px-1 pb-1 pt-2">
          <PublishButton published={published} onToggle={() => onTogglePublished(card)} />
        </div>
      ) : null}
    </article>
  );
}

export const ReelCard = memo(ReelCardBase);
