"use client";

import { useMemo, useState } from "react";
import { GalleryHorizontalEnd } from "lucide-react";
import { resolveCardPreviewUrl } from "@/lib/dropbox-links";
import { flagMeta } from "@/lib/carousels";
import { CarouselFlag, CarouselStatusRow } from "@/lib/types";
import { cn } from "@/lib/utils";

export const URGENT_COLOR = "#d4434a";
export const ATTENTION_COLOR = "#d98a2b";

// Fixed-size image box: fills it, fades in when loaded, never pushes the layout.
// Dropbox links go through the thumbnail proxy first and fall back to the raw link if the proxy fails.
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
    const resolved = resolveCardPreviewUrl(src, small ? { variant: "canvas-512" } : undefined);
    return Array.from(new Set([resolved, src].filter((value): value is string => Boolean(value))));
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
            "absolute inset-0 h-full w-full transition-opacity duration-700",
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
  const meta = flagMeta(flag);
  const urgent = flag === "urgent";
  const className = cn(
    "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium transition-all sm:h-7 sm:px-2.5 sm:text-[12px] duration-300 [transition-timing-function:var(--spring)]",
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
      <span className={className} title={title}>
        {dot}
        {meta.label}
      </span>
    );
  }
  return (
    <button type="button" className={className} onClick={onClick} title={title} aria-pressed={active}>
      {dot}
      {meta.label}
    </button>
  );
}

// Ring color for a card that needs attention: urgent is red, any other mark is amber.
export function attentionColor(flags: CarouselFlag[]) {
  if (flags.includes("urgent")) return URGENT_COLOR;
  if (flags.length) return ATTENTION_COLOR;
  return null;
}
