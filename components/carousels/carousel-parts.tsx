"use client";

import { Dot, Tag, Thumb } from "@/components/section-kit";
import { flagMeta } from "@/lib/carousels";
import { CarouselFlag, CarouselStatusRow } from "@/lib/types";
import { cn } from "@/lib/utils";

export const URGENT_COLOR = "#e5484d";
export const ATTENTION_COLOR = "#e39a2d";

export function CarouselCover({ src, alt, className, contain = false }: { src: string | null; alt: string; className?: string; contain?: boolean }) {
  return <Thumb src={src} alt={alt} contain={contain} className={cn("w-full", className)} />;
}

export function StatusDot({ color, size = 8 }: { color: string; size?: number }) {
  return <Dot color={color} size={size} />;
}

export function CarouselStatusBadge({ status }: { status?: CarouselStatusRow }) {
  return <Tag color={status?.color || "#94a3b8"}>{status?.title || "Без статуса"}</Tag>;
}

export function FlagChip({ flag, onClick, active = true, title }: { flag: CarouselFlag; onClick?: () => void; active?: boolean; title?: string }) {
  const meta = flagMeta(flag);
  const urgent = flag === "urgent";
  const className = cn(
    "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-semibold transition",
    active
      ? urgent
        ? "border-[#e5484d] bg-[#e5484d] text-white"
        : "border-transparent bg-[rgba(16,24,40,.06)] text-[var(--ink)]"
      : "border-dashed border-[var(--hair-strong)] bg-transparent text-[var(--ink-faint)]",
    onClick ? "cursor-pointer hover:border-[var(--ink-soft)]" : ""
  );
  const dot = <Dot color={urgent && active ? "#fff" : active ? meta.color : "var(--ink-faint)"} size={6} />;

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

// Outline color for a card that needs attention: urgent is red, any other mark is amber.
export function attentionColor(flags: CarouselFlag[]) {
  if (flags.includes("urgent")) return URGENT_COLOR;
  if (flags.length) return ATTENTION_COLOR;
  return null;
}
