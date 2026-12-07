"use client";

import { useMemo, useState } from "react";
import { ImageOff } from "lucide-react";
import { resolveCardPreviewUrl } from "@/lib/dropbox-links";
import { flagMeta } from "@/lib/carousels";
import { CarouselFlag, CarouselStatusRow } from "@/lib/types";
import { cn } from "@/lib/utils";

// Dropbox links go through the existing thumbnail proxy; uploaded files and other links load as they are.
export function CarouselCover({
  src,
  alt,
  className,
  rounded = "rounded-[22px]",
  contain = false,
  small = false
}: {
  src: string | null;
  alt: string;
  className?: string;
  rounded?: string;
  contain?: boolean;
  small?: boolean;
}) {
  const resolved = useMemo(() => resolveCardPreviewUrl(src), [src]);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const current = failedSrc === resolved ? src : resolved;

  return (
    <div
      className={cn("relative w-full overflow-hidden border", rounded, className)}
      style={{ borderColor: "var(--theme-border-soft)", background: "var(--theme-image-bg)" }}
    >
      {current ? (
        <>
          {!loaded ? <div className="absolute inset-0 animate-pulse" style={{ background: "var(--theme-surface-soft)" }} /> : null}
          <img
            src={current}
            alt={alt}
            loading="lazy"
            decoding="async"
            draggable={false}
            onLoad={() => setLoaded(true)}
            onError={() => {
              if (current !== src) setFailedSrc(resolved);
              else setLoaded(true);
            }}
            className={cn("absolute inset-0 h-full w-full transition-opacity duration-500", contain ? "object-contain" : "object-cover", loaded ? "opacity-100" : "opacity-0")}
          />
        </>
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs" style={{ color: "var(--theme-text-muted)" }}>
          <ImageOff className={small ? "h-4 w-4 opacity-50" : "h-5 w-5 opacity-60"} />
          {small ? null : "Нет обложки"}
        </div>
      )}
    </div>
  );
}

export function StatusDot({ color, size = 8 }: { color: string; size?: number }) {
  return <span className="inline-block shrink-0 rounded-full" style={{ width: size, height: size, backgroundColor: color, boxShadow: `0 0 12px ${color}` }} />;
}

export function CarouselStatusBadge({ status }: { status?: CarouselStatusRow }) {
  const color = status?.color || "#94a3b8";
  return (
    <span
      className="inline-flex max-w-full items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-medium"
      style={{
        borderColor: `${color}55`,
        background: `color-mix(in srgb, ${color} 14%, var(--theme-surface-strong))`,
        color: "var(--theme-text)"
      }}
    >
      <StatusDot color={color} />
      <span className="truncate">{status?.title || "Без статуса"}</span>
    </span>
  );
}

export function FlagChip({ flag, onClick, active = true, title }: { flag: CarouselFlag; onClick?: () => void; active?: boolean; title?: string }) {
  const meta = flagMeta(flag);
  const style = active
    ? { borderColor: `${meta.color}88`, background: `color-mix(in srgb, ${meta.color} 20%, transparent)`, color: "var(--theme-text)" }
    : { borderColor: "var(--theme-border)", background: "transparent", color: "var(--theme-text-muted)" };
  const className = cn(
    "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-5 transition",
    flag === "urgent" && active ? "uppercase tracking-wide" : "",
    onClick ? "hover:brightness-110 active:scale-[0.98]" : ""
  );

  if (!onClick) {
    return (
      <span className={className} style={style} title={title}>
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: meta.color }} />
        {meta.label}
      </span>
    );
  }

  return (
    <button type="button" className={className} style={style} onClick={onClick} title={title}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: active ? meta.color : "var(--theme-text-muted)" }} />
      {meta.label}
    </button>
  );
}

export function pillStyle(active: boolean) {
  return {
    color: active ? "var(--theme-text)" : "var(--theme-text-muted)",
    background: active ? "var(--theme-surface-strong)" : "transparent",
    boxShadow: active ? "0 0 0 1px var(--theme-border) inset, 0 10px 28px color-mix(in srgb, var(--theme-accent) 16%, transparent)" : "none"
  } as const;
}

export function attentionStyle(flags: CarouselFlag[]) {
  if (flags.includes("urgent")) {
    return { borderColor: "#ef444499", boxShadow: "0 0 0 1px #ef444455 inset, 0 0 34px #ef444433" };
  }
  if (flags.length) {
    return { borderColor: "#f9731677", boxShadow: "0 0 0 1px #f9731633 inset, 0 0 26px #f9731622" };
  }
  return { borderColor: "var(--theme-border)", boxShadow: "var(--theme-shadow-lift)" };
}
