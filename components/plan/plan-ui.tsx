"use client";

import { memo, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowUpRight, ChevronLeft, ChevronRight, ImageOff, X } from "lucide-react";
import { resolveCardPreviewUrl } from "@/lib/dropbox-links";
import type { PlanCard } from "@/lib/plan/board";
import { monthTitleRu } from "@/lib/plan/dates";
import { cn } from "@/lib/utils";

/* Accent and tile colours come from globals.css; the fallbacks keep the plan readable if a var is missing. */
export const LIME = "var(--accent-lime, #d4f25a)";
const TILES = {
  green: "var(--tile-green, linear-gradient(135deg, #eef8d8 0%, #dcf09a 100%))",
  peach: "var(--tile-peach, linear-gradient(135deg, #fff0e6 0%, #ffd9c2 100%))",
  rose: "var(--tile-rose, linear-gradient(135deg, #fdeef2 0%, #f8d3de 100%))"
};

export function coverUrl(card: PlanCard | null | undefined) {
  return card?.thumbnail_url ? resolveCardPreviewUrl(card.thumbnail_url, { variant: "canvas-512" }) : null;
}

/** 9:16 cover in a fixed box: the layout never jumps, a broken image turns into a quiet placeholder. */
export const PlanCover = memo(function PlanCover({
  card,
  className,
  eager = false
}: {
  card: PlanCard | null | undefined;
  className?: string;
  eager?: boolean;
}) {
  const src = coverUrl(card);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = src && failedSrc !== src;

  return (
    <div className={cn("relative aspect-[9/16] shrink-0 overflow-hidden bg-[var(--hair-soft)]", className)}>
      {showImage ? (
        <img
          src={src}
          alt=""
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          draggable={false}
          onError={() => setFailedSrc(src)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : card ? (
        <div className="absolute inset-0 grid place-items-center text-[var(--ink-faint)]">
          <ImageOff className="h-4 w-4" strokeWidth={1.6} />
        </div>
      ) : null}
    </div>
  );
});

export function useIsDesktop() {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 1024px)");
    const update = () => setDesktop(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return desktop;
}

/** Bottom sheet on phones, floating side panel on wide screens. No blur, one light overlay. */
export function PlanSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  wide = false
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="no-print fixed inset-0 z-50 flex items-end md:items-stretch md:justify-end md:p-3">
      <style>{"@keyframes planSideIn{from{transform:translateX(24px);opacity:0}to{transform:none;opacity:1}}"}</style>
      <button type="button" aria-label="Закрыть" className="absolute inset-0 bg-[rgba(17,18,20,.28)]" onClick={onClose} />
      <section
        role="dialog"
        aria-modal="true"
        className={cn(
          "relative flex max-h-[88dvh] w-full animate-[sheetUp_.22s_cubic-bezier(.2,.8,.2,1)] flex-col rounded-t-[28px] bg-white shadow-[0_-10px_40px_rgba(17,18,20,.10)] md:max-h-none md:animate-[planSideIn_.18s_ease-out] md:rounded-[28px] md:shadow-[0_20px_60px_rgba(17,18,20,.14)]",
          wide ? "md:w-[520px]" : "md:w-[440px]"
        )}
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[var(--hair-strong)] md:hidden" />
        <header className="flex items-start gap-3 px-5 pb-3 pt-3 md:px-6 md:pt-6">
          <div className="min-w-0 flex-1">
            <h2 className="text-[19px] font-bold leading-tight tracking-[-0.02em] text-[var(--ink)]">{title}</h2>
            {subtitle ? <div className="mt-0.5 text-[13px] text-[var(--ink-faint)]">{subtitle}</div> : null}
          </div>
          <RoundButton label="Закрыть" onClick={onClose}>
            <X className="h-4 w-4" />
          </RoundButton>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
      </section>
    </div>,
    document.body
  );
}

const ROUND = "grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-[var(--ink)] shadow-[0_1px_2px_rgba(17,18,20,.06),0_4px_14px_rgba(17,18,20,.06)] ring-1 ring-[var(--hair-soft)] transition hover:bg-[var(--ink)] hover:text-white disabled:pointer-events-none disabled:opacity-35";

/** White circle icon button. */
export function RoundButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} className={ROUND}>
      {children}
    </button>
  );
}

/** White circle with ↗ that opens a link in a new tab. */
export function ArrowLink({ href, label }: { href: string; label: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" aria-label={label} title={label} className={ROUND}>
      <ArrowUpRight className="h-[18px] w-[18px]" />
    </a>
  );
}

/** "‹  Декабрь 2026  ›" with round arrow buttons. */
export function MonthNav({
  month,
  prev,
  next,
  onChange
}: {
  month: string;
  prev: string | null;
  next: string | null;
  onChange: (month: string) => void;
}) {
  return (
    <div className="flex items-center gap-3">
      <h1 className="display min-w-0 whitespace-nowrap text-[28px] font-bold leading-none tracking-[-0.04em] text-[var(--ink)] sm:text-[48px]">{monthTitleRu(month)}</h1>
      <div className="flex shrink-0 gap-1.5">
        <RoundButton label="Предыдущий месяц" disabled={!prev} onClick={() => prev && onChange(prev)}>
          <ChevronLeft className="h-4 w-4" />
        </RoundButton>
        <RoundButton label="Следующий месяц" disabled={!next} onClick={() => next && onChange(next)}>
          <ChevronRight className="h-4 w-4" />
        </RoundButton>
      </div>
    </div>
  );
}

export type StatTile = { tone: keyof typeof TILES; label: string; value: number; unit?: string };

/** Soft gradient tiles with one big number each. */
export function StatTiles({ tiles }: { tiles: StatTile[] }) {
  return (
    <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
      {tiles.map((tile) => (
        <div key={tile.label} className="rounded-[22px] px-3.5 py-3 sm:rounded-[28px] sm:px-6 sm:py-5" style={{ background: TILES[tile.tone] }}>
          <div className="text-[12px] font-semibold text-[var(--ink-soft)] sm:text-[13px]">{tile.label}</div>
          <div className="mt-1 flex items-baseline gap-1 sm:mt-3">
            <span className="text-[28px] font-bold leading-none tracking-[-0.04em] text-[var(--ink)] tabular-nums sm:text-[44px]">{tile.value}</span>
            {tile.unit ? <span className="text-[13px] font-semibold text-[var(--ink-faint)] sm:text-[15px]">{tile.unit}</span> : null}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Lime pill for "сегодня" / "эта неделя". */
export function LimePill({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-6 items-center whitespace-nowrap rounded-full px-2.5 text-[11px] font-bold text-[var(--ink)]" style={{ background: LIME }}>
      {children}
    </span>
  );
}

export function cardMeta(card: PlanCard) {
  return [card.project_name, card.room_zone].filter(Boolean).join(" · ");
}

/** 1 день, 2 дня, 5 дней */
export function plural(value: number, one: string, few: string, many: string) {
  const mod10 = value % 10;
  const mod100 = value % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}
