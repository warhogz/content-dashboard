"use client";

import { memo, useMemo, useState } from "react";
import { Check, EyeOff, ImageOff, Pin } from "lucide-react";
import { coverCandidates } from "@/lib/dropbox-links";
import { reelStateMeta, shortDate, stateDate, type ReelState } from "@/lib/reels";
import { cn } from "@/lib/utils";
import type { ContentCard } from "@/lib/types";
import type { PlanPlace } from "@/lib/plan/placed";
import { PlanBadge } from "@/components/plan-badge";

export function ReelCover({
  src,
  alt,
  size = "grid",
  className,
  imgClassName
}: {
  src: string | null | undefined;
  alt: string;
  size?: "grid" | "full";
  className?: string;
  imgClassName?: string;
}) {
  // Dropbox covers go through our own site (it answers with the saved copy).
  const candidates = useMemo(() => coverCandidates(src, size === "grid" ? { variant: "canvas-512" } : undefined), [src, size]);
  const [failed, setFailed] = useState<string[]>([]);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const url = candidates.find((value) => !failed.includes(value)) ?? null;
  const loaded = Boolean(url) && loadedUrl === url;

  return (
    <div className={cn("relative overflow-hidden bg-[var(--paper-deep)]", className)}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt={alt}
          loading={size === "grid" ? "lazy" : "eager"}
          decoding="async"
          draggable={false}
          // The picture may finish loading before React attaches onLoad (cached / server-rendered).
          ref={(img) => {
            if (img?.complete && img.naturalWidth > 0 && !loaded) setLoadedUrl(url);
          }}
          onLoad={() => setLoadedUrl(url)}
          onError={() => setFailed((list) => [...list, url])}
          className={cn("absolute inset-0 h-full w-full object-cover transition-opacity duration-300", loaded ? "opacity-100" : "opacity-0", imgClassName)}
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
  return <span className="inline-block h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: reelStateMeta(state).color }} />;
}

/** iOS-style switch. Stops the click from reaching the card behind it. */
export function PublishSwitch({
  published,
  onToggle,
  size = "md",
  trial = false,
  className
}: {
  published: boolean;
  onToggle: () => void;
  size?: "sm" | "md" | "lg";
  /** In «Пробный режим» the mark means «выложен пробно» and is amber. */
  trial?: boolean;
  className?: string;
}) {
  const label = trial ? "Выложен пробно" : "Опубликован";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={published}
      aria-label={label}
      title={published ? `${label} · снять отметку` : trial ? "Отметить: выложен в пробном режиме" : "Отметить опубликованным"}
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
      className={cn("switch", trial && "switch-trial", size === "sm" && "switch-sm", size === "lg" && "switch-lg", className)}
    />
  );
}

/** «Опубликован 4 дек» or, for a trial reel, «Выложен пробно 4 дек». */
export function publishedLabel(state: ReelState, publishedAt: string | null | undefined) {
  return `${state === "trial" ? "Выложен пробно" : "Опубликован"} ${shortDate(publishedAt)}`.trim();
}

function ReelCardBase({
  card,
  state,
  planned,
  editable,
  index,
  picked,
  picking,
  onOpen,
  onPick,
  onTogglePublished
}: {
  card: ContentCard;
  state: ReelState;
  /** Its date in the plan, if it stands there. */
  planned?: PlanPlace | null;
  editable: boolean;
  index: number;
  picked: boolean;
  picking: boolean;
  onOpen: (card: ContentCard) => void;
  onPick: (card: ContentCard) => void;
  onTogglePublished: (card: ContentCard) => void;
}) {
  const meta = reelStateMeta(state);
  const published = Boolean(card.published_at);
  const since = shortDate(stateDate(card));

  return (
    <article
      className={cn(
        "rv group relative aspect-[4/5.6] cursor-pointer overflow-hidden rounded-[22px] bg-[var(--paper-deep)] shadow-[var(--shadow-1)] transition-[transform,box-shadow] duration-500 [transition-timing-function:var(--spring)] sm:aspect-[4/5] sm:rounded-[28px]",
        picked ? "scale-[.965] shadow-[0_0_0_3px_var(--bg),0_0_0_5.5px_var(--wine-2),var(--shadow-2)]" : "hover:-translate-y-1 hover:shadow-[var(--shadow-2)]"
      )}
      style={{ "--i": Math.min(index, 12) + 4 } as React.CSSProperties}
      onClick={() => (picking ? onPick(card) : onOpen(card))}
    >
      <ReelCover
        src={card.thumbnail_url}
        alt={card.title}
        className="absolute inset-0"
        imgClassName={cn("transition-[transform,filter,opacity] duration-[900ms] [transition-timing-function:var(--ease)] group-hover:scale-[1.05]", picked && "brightness-[.92] saturate-[.85]")}
      />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,.2),transparent_26%,transparent_62%,rgba(0,0,0,.25))]" />

      <div className="absolute inset-x-2.5 top-2.5 flex items-start gap-1.5">
        {/* State, and under it the day it stands in the plan. */}
        <div className="flex min-w-0 flex-col items-start gap-1">
          <span className="frost inline-flex h-6 items-center gap-1.5 rounded-full px-2 text-[11px] font-medium sm:h-[26px] sm:px-2.5 sm:text-[12px]">
            <StateDot state={state} />
            {meta.short}
          </span>
          {state === "trash" ? null : <PlanBadge place={planned} published={published} />}
        </div>
        {editable && card.is_pinned ? (
          <span className="frost grid h-6 w-6 place-items-center rounded-full sm:h-[26px] sm:w-[26px]" title="Закреплён">
            <Pin className="h-3 w-3" />
          </span>
        ) : null}
        {editable && card.is_hidden ? (
          <span className="frost inline-flex h-6 items-center gap-1 rounded-full px-2 text-[11px] font-medium sm:h-[26px]" title="Скрыт с сайта">
            <EyeOff className="h-3 w-3" /> скрыт
          </span>
        ) : null}
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onPick(card);
          }}
          aria-pressed={picked}
          aria-label={picked ? "Убрать из выбора" : "Выбрать для PDF"}
          title={picked ? "Убрать из выбора" : "Выбрать для PDF"}
          className={cn(
            "ml-auto grid h-7 w-7 shrink-0 place-items-center rounded-full backdrop-blur-[10px] transition-all duration-300 [transition-timing-function:var(--spring)] sm:h-8 sm:w-8",
            picked
              ? "wine"
              : "bg-white/20 shadow-[inset_0_0_0_1.6px_rgba(255,255,255,.95),0_4px_12px_-4px_rgba(0,0,0,.35)] hover:bg-white/40",
            !picked && !picking && "[@media(hover:hover)]:opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
          )}
        >
          <Check className={cn("h-[15px] w-[15px] transition-transform duration-300 [transition-timing-function:var(--spring)]", picked ? "scale-100" : "scale-0")} strokeWidth={3} />
        </button>
      </div>

      {/* Phone: title on its own line (two lines max), status + switch below.
          Computer: title and status on the left, switch on the right. */}
      <div className="frost absolute inset-x-1.5 bottom-1.5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1.5 rounded-[16px] px-2.5 pb-2 pt-2.5 sm:inset-x-2 sm:bottom-2 sm:gap-x-3 sm:gap-y-0.5 sm:rounded-[20px] sm:py-3 sm:pl-3.5 sm:pr-3">
        <div className="line-clamp-2 text-[13.5px] font-medium leading-[1.2] tracking-[-0.02em] col-span-2 sm:col-span-1 sm:line-clamp-1 sm:text-[15px] sm:leading-tight">{card.title}</div>
        {published && state !== "trash" ? (
          <div className={cn("flex min-w-0 items-center gap-1 text-[11px] font-medium col-start-1 row-start-2 sm:text-[12px]", state === "trial" ? "text-[#b8632a]" : "text-[var(--pub)]")}>
            <Check className="hidden h-3 w-3 shrink-0 sm:block" strokeWidth={3} />
            <span className="truncate sm:hidden">{state === "trial" ? "пробно" : "выложен"} {shortDate(card.published_at)}</span>
            <span className="hidden truncate sm:inline">{publishedLabel(state, card.published_at)}</span>
          </div>
        ) : (
          <div className="min-w-0 truncate text-[11px] text-[var(--ink-soft)] col-start-1 row-start-2 sm:text-[12px]">
            {card.project_name ? <span className="hidden sm:inline">{card.project_name} · </span> : null}
            {since ? `с ${since}` : meta.short}
          </div>
        )}
        {state !== "trash" && !picking ? (
          <span className="col-start-2 row-start-2 flex sm:row-span-2 sm:row-start-1">
            <PublishSwitch published={published} trial={state === "trial"} onToggle={() => onTogglePublished(card)} size="sm" className="sm:hidden" />
            <PublishSwitch published={published} trial={state === "trial"} onToggle={() => onTogglePublished(card)} className="hidden sm:block" />
          </span>
        ) : null}
      </div>
    </article>
  );
}

export const ReelCard = memo(ReelCardBase);
