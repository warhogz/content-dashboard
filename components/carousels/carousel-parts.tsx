"use client";

import { useMemo, useState } from "react";
import { Check, GalleryHorizontalEnd, Plus, X } from "lucide-react";
import { coverCandidates } from "@/lib/dropbox-links";
import { CAROUSEL_FLAGS, FLAG_MAX_LENGTH, cleanFlag, flagMeta, isShelfFlag, normalizeFlags } from "@/lib/carousels";
import { CarouselFlag, CarouselStatusRow } from "@/lib/types";
import { cn } from "@/lib/utils";

export const URGENT_COLOR = "#d4434a";
export const ATTENTION_COLOR = "#d98a2b";

// Fixed-size image box: fills it, fades in when loaded, never pushes the layout.
// Dropbox links go through our own site (it answers with the saved copy), then the raw link.
export function CarouselCover({
  src,
  alt,
  className,
  imgClassName,
  contain = false,
  small = false
}: {
  src: string | null;
  alt: string;
  className?: string;
  imgClassName?: string;
  contain?: boolean;
  /** Grid-size thumbnail (smaller file). */
  small?: boolean;
}) {
  const candidates = useMemo(() => {
    const list = [...coverCandidates(src, small ? { variant: "canvas-512" } : undefined), src];
    return Array.from(new Set(list.filter((value): value is string => Boolean(value))));
  }, [src, small]);
  const [failed, setFailed] = useState<string[]>([]);
  const [loaded, setLoaded] = useState<string | null>(null);
  const current = candidates.find((url) => !failed.includes(url)) ?? null;

  return (
    <div className={cn("relative w-full overflow-hidden bg-[var(--paper-deep)]", className)}>
      {current ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={current}
          alt={alt}
          loading="lazy"
          decoding="async"
          draggable={false}
          // A cached picture can finish loading before React attaches onLoad: show it right away then.
          ref={(img) => {
            if (img?.complete && img.naturalWidth > 0 && loaded !== current) setLoaded(current);
          }}
          onLoad={() => setLoaded(current)}
          onError={() => setFailed((list) => [...list, current])}
          className={cn(
            "absolute inset-0 h-full w-full transition-opacity duration-300",
            contain ? "object-contain" : "object-cover",
            loaded === current ? "opacity-100" : "opacity-0",
            imgClassName
          )}
        />
      ) : (
        <div className="absolute inset-0 grid place-items-center bg-[radial-gradient(120%_90%_at_20%_10%,rgba(255,255,255,.7),transparent_60%),linear-gradient(160deg,#ebe6e1,#ddd6d0)] text-[rgba(18,17,19,.28)]">
          <GalleryHorizontalEnd className="h-7 w-7" strokeWidth={1.3} />
        </div>
      )}
    </div>
  );
}

export function StatusDot({ color, size = 8 }: { color: string; size?: number }) {
  return <span aria-hidden className="inline-block shrink-0 rounded-full" style={{ width: size, height: size, background: color, boxShadow: `0 0 0 3px color-mix(in srgb, ${color} 18%, transparent)` }} />;
}

export function CarouselStatusBadge({ status, className }: { status?: CarouselStatusRow; className?: string }) {
  return (
    <span className={cn("inline-flex h-8 max-w-full items-center gap-2 rounded-full bg-white/80 px-3 text-[13px] font-medium shadow-[inset_0_0_0_1px_var(--hair)]", className)}>
      <StatusDot color={status?.color || "#a6a2a3"} size={7} />
      <span className="truncate">{status?.title || "Без статуса"}</span>
    </span>
  );
}

export function FlagChip({ flag, onClick, active = true, title, onPhoto = false }: { flag: CarouselFlag; onClick?: () => void; active?: boolean; title?: string; onPhoto?: boolean }) {
  // The mark of «Креативы» / «Отложенные» is not a label.
  if (isShelfFlag(flag)) return null;
  const meta = flagMeta(flag);
  const urgent = flag === "urgent";
  const className = cn(
    "inline-flex h-8 max-w-full shrink-0 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium transition-all sm:h-7 sm:px-2.5 sm:text-[12px] duration-300 [transition-timing-function:var(--spring)]",
    active
      ? urgent
        ? "bg-[linear-gradient(135deg,#c93a44,#e0626a)] text-white shadow-[inset_0_1px_0_rgba(255,255,255,.25),0_6px_14px_-6px_rgba(201,58,68,.6)]"
        : onPhoto
          ? "frost text-[var(--ink)]"
          : "bg-[rgba(18,17,19,.05)] text-[var(--ink)]"
      : "bg-transparent text-[var(--ink-faint)] shadow-[inset_0_0_0_1px_var(--hair-strong)]",
    onClick ? "cursor-pointer hover:scale-[1.04] active:scale-95" : ""
  );
  const dot = <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: urgent && active ? "#fff" : active ? meta.color : "var(--ink-faint)" }} />;

  if (!onClick) {
    return (
      <span className={className} title={title ?? meta.label}>
        {dot}
        <span className="truncate">{meta.label}</span>
      </span>
    );
  }
  return (
    <button type="button" className={className} onClick={onClick} title={title ?? meta.label} aria-pressed={active}>
      {dot}
      <span className="truncate">{meta.label}</span>
    </button>
  );
}

/**
 * Labels of one carousel: tap a chip to put it on or take it off; «+ Своя плашка» adds any text
 * («ждём текст от Ксюши», «ждём материал от дизайнеров»). Several at once are fine.
 * `known` are typed labels already used on other carousels, offered as ready chips.
 */
export function FlagPicker({ flags, known, onChange }: { flags: CarouselFlag[]; known: string[]; onChange: (flags: CarouselFlag[]) => void }) {
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const options = [...CAROUSEL_FLAGS.map((flag) => flag.value), ...known, ...flags].filter((flag, index, all) => all.indexOf(flag) === index);
  const toggle = (flag: CarouselFlag) => onChange(flags.includes(flag) ? flags.filter((item) => item !== flag) : normalizeFlags([...flags, flag]));
  const add = () => {
    const flag = cleanFlag(text);
    if (flag && !flags.includes(flag)) onChange(normalizeFlags([...flags, flag]));
    setText("");
    setAdding(false);
  };

  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((flag) => (
        <FlagChip key={flag} flag={flag} active={flags.includes(flag)} onClick={() => toggle(flag)} />
      ))}
      {adding ? (
        <span className="inline-flex h-8 max-w-full items-center gap-1 rounded-full bg-white pl-3 pr-1 shadow-[inset_0_0_0_1px_var(--hair-strong)] sm:h-7">
          <input
            autoFocus
            value={text}
            maxLength={FLAG_MAX_LENGTH}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                add();
              }
              if (event.key === "Escape") setAdding(false);
            }}
            placeholder="ждём текст от Ксюши"
            className="w-[190px] min-w-0 bg-transparent text-[16px] outline-none placeholder:text-[var(--ink-faint)] sm:text-[12.5px]"
          />
          <button type="button" aria-label="Добавить плашку" onClick={add} className="grid h-6 w-6 place-items-center rounded-full bg-[var(--ink)] text-white active:scale-90 sm:h-5 sm:w-5">
            <Check className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
          </button>
          <button type="button" aria-label="Отмена" onClick={() => setAdding(false)} className="grid h-6 w-6 place-items-center rounded-full text-[var(--ink-faint)] hover:text-[var(--ink)] sm:h-5 sm:w-5">
            <X className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
          </button>
        </span>
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="inline-flex h-8 items-center gap-1 rounded-full px-3 text-[12.5px] font-medium text-[var(--ink-soft)] shadow-[inset_0_0_0_1px_var(--hair-strong)] transition hover:text-[var(--ink)] active:scale-95 sm:h-7 sm:px-2.5 sm:text-[12px]"
        >
          <Plus className="h-3.5 w-3.5" /> Своя плашка
        </button>
      )}
    </div>
  );
}

// Ring color for a card that needs attention: urgent is red, any other mark is amber.
export function attentionColor(flags: CarouselFlag[]) {
  if (flags.includes("urgent")) return URGENT_COLOR;
  // «пробный режим» is a state, not something the carousel is waiting for; neither are Креативы / Отложенные.
  if (flags.some((flag) => flag !== "trial" && !isShelfFlag(flag))) return ATTENTION_COLOR;
  return null;
}
