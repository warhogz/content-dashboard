"use client";

// Small building blocks shared by the Carousels, Bloggers and Press sections:
// page header, chip rows, search, image box, sheet (full screen on phone, centered panel on desktop) and form fields.

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowUpRight, ChevronDown, ImageOff, Search, X } from "lucide-react";
import { resolveCardPreviewUrl } from "@/lib/dropbox-links";
import { cn } from "@/lib/utils";

/* ---------- Page header ---------- */

export function PageHead({ title, summary, actions }: { title: string; summary?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pb-5 pt-6 sm:pb-6 sm:pt-10">
      <div className="min-w-0">
        <h1 className="display text-[34px] font-semibold leading-none tracking-[-0.035em] text-[var(--ink)] sm:text-[46px]">{title}</h1>
        {summary ? <p className="mt-2 text-[14px] leading-5 text-[var(--ink-soft)]">{summary}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

/* ---------- Stat tiles ---------- */

const TILE_BG = {
  green: "var(--tile-green, linear-gradient(135deg,#e6f3df 0%,#d9efc4 100%))",
  peach: "var(--tile-peach, linear-gradient(135deg,#fdeee2 0%,#f9dcc6 100%))",
  rose: "var(--tile-rose, linear-gradient(135deg,#fbe8ee 0%,#f4d3de 100%))",
  white: "var(--white, #fff)"
} as const;

export type TileTone = keyof typeof TILE_BG;

// Soft gradient tile for a key count: big bold number, small muted unit, round arrow button.
export function StatTile({
  label,
  value,
  unit,
  tone = "white",
  active = false,
  onClick
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  tone?: TileTone;
  active?: boolean;
  onClick?: () => void;
}) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="text-[12px] font-semibold leading-4 text-[var(--ink-soft)] sm:text-[13px]">{label}</span>
        {onClick ? (
          <span
            aria-hidden
            className="-mr-1 -mt-1 hidden h-8 w-8 shrink-0 items-center justify-center rounded-full transition sm:flex"
            style={{ background: active ? "var(--ink)" : "rgba(255,255,255,.85)", color: active ? "#fff" : "var(--ink)" }}
          >
            <ArrowUpRight className="h-4 w-4" />
          </span>
        ) : null}
      </div>
      <div className="mt-3 flex items-baseline gap-1.5 sm:mt-5">
        <span className="display text-[28px] font-semibold leading-none tracking-[-0.04em] text-[var(--ink)] sm:text-[40px]">{value}</span>
        {unit ? <span className="truncate text-[12px] font-semibold text-[var(--ink-faint)] sm:text-[13px]">{unit}</span> : null}
      </div>
    </>
  );
  const className = cn(
    "min-w-0 rounded-[22px] p-3.5 text-left transition sm:rounded-[26px] sm:p-5",
    tone === "white" ? "shadow-[0_1px_2px_rgba(16,24,40,.04),0_8px_24px_rgba(16,24,40,.05)]" : "",
    active ? "ring-2 ring-[var(--ink)]" : "",
    onClick ? "cursor-pointer hover:-translate-y-px" : ""
  );
  return onClick ? (
    <button type="button" onClick={onClick} aria-pressed={active} className={className} style={{ background: TILE_BG[tone] }}>
      {body}
    </button>
  ) : (
    <div className={className} style={{ background: TILE_BG[tone] }}>
      {body}
    </div>
  );
}

export function StatTiles({ children }: { children: ReactNode }) {
  return <div className="mb-6 grid grid-cols-3 gap-2 sm:gap-3">{children}</div>;
}

// White round button with an arrow: "open" on cards.
export function RoundArrow({ onClick, href, label, className }: { onClick?: () => void; href?: string; label: string; className?: string }) {
  const classes = cn(
    "flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--hair)] bg-white text-[var(--ink)] transition hover:bg-[var(--ink)] hover:text-white",
    className
  );
  if (href) {
    return (
      <a href={href} target="_blank" rel="noreferrer" aria-label={label} title={label} className={classes} onClick={(event) => event.stopPropagation()}>
        <ArrowUpRight className="h-4 w-4" />
      </a>
    );
  }
  return (
    <button type="button" aria-label={label} title={label} className={classes} onClick={onClick}>
      <ArrowUpRight className="h-4 w-4" />
    </button>
  );
}

/* ---------- Chips ---------- */

// A row of chips that scrolls sideways on phones and wraps on wide screens.
export function ChipRow({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0", className)}>{children}</div>;
}

export function Chip({
  active = false,
  onClick,
  count,
  dot,
  children,
  muted = false,
  title
}: {
  active?: boolean;
  onClick?: () => void;
  count?: number;
  dot?: string;
  children: ReactNode;
  muted?: boolean;
  title?: string;
}) {
  return (
    <button type="button" className={cn("chip shrink-0", muted && !active ? "opacity-55" : "")} data-active={active} onClick={onClick} title={title} aria-pressed={active}>
      {dot ? <Dot color={dot} /> : null}
      {children}
      {count !== undefined ? <span className="chip-count">{count}</span> : null}
    </button>
  );
}

export function Dot({ color, size = 8 }: { color: string; size?: number }) {
  return <span aria-hidden className="inline-block shrink-0 rounded-full" style={{ width: size, height: size, background: color }} />;
}

// Small hairline label with a colored dot: statuses on cards.
export function Tag({ color, children, className }: { color?: string; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex h-7 max-w-full items-center gap-1.5 rounded-full bg-[rgba(16,24,40,.05)] px-2.5 text-[12px] font-semibold text-[var(--ink)]", className)}>
      {color ? <Dot color={color} size={7} /> : null}
      <span className="truncate">{children}</span>
    </span>
  );
}

/* ---------- Inputs ---------- */

export function SearchField({ value, onChange, placeholder, className }: { value: string; onChange: (value: string) => void; placeholder: string; className?: string }) {
  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-faint)]" />
      <input type="search" value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="field pl-10 pr-10" enterKeyHint="search" />
      {value ? (
        <button type="button" aria-label="Очистить" onClick={() => onChange("")} className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-[var(--ink-faint)] hover:text-[var(--ink)]">
          <X className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}

export function SelectField({ className, children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className={cn("relative", className)}>
      <select {...props} className="field cursor-pointer appearance-none pr-10">
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-faint)]" />
    </div>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("grid min-w-0 content-start gap-1.5", className)}>
      <span className="text-[13px] font-semibold text-[var(--ink-soft)]">
        {label}
        {hint ? <span className="font-normal text-[var(--ink-faint)]"> · {hint}</span> : null}
      </span>
      {children}
    </label>
  );
}

// A titled block inside a form; blocks are separated by hairlines, no boxes.
export function FormBlock({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="grid gap-4 border-t border-[var(--hair)] pt-5 first:border-t-0 first:pt-0">
      <div>
        <h3 className="eyebrow">{title}</h3>
        {note ? <p className="mt-1 text-[13px] leading-5 text-[var(--ink-faint)]">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

export function Segmented<T extends string>({ value, onChange, options, className }: { value: T; onChange: (value: T) => void; options: Array<{ value: T; label: ReactNode }>; className?: string }) {
  return (
    <div className={cn("inline-flex w-fit rounded-full border border-[var(--hair)] bg-white p-[3px]", className)} role="radiogroup">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className="inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-bold transition"
            style={{ background: active ? "var(--ink)" : "transparent", color: active ? "#fff" : "var(--ink-soft)" }}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/* ---------- Image box ---------- */

// Fixed-size box: the image always fills it (object-cover), loads lazily and never pushes the layout.
// Dropbox links go through the thumbnail proxy first and fall back to the raw link if the proxy fails.
export function Thumb({
  src,
  alt,
  className,
  contain = false,
  fallback
}: {
  src: string | null | undefined;
  alt: string;
  className?: string;
  contain?: boolean;
  fallback?: ReactNode;
}) {
  const candidates = useMemo(() => {
    const resolved = resolveCardPreviewUrl(src);
    return Array.from(new Set([resolved, src].filter((value): value is string => Boolean(value))));
  }, [src]);
  const [failed, setFailed] = useState<string[]>([]);
  const current = candidates.find((url) => !failed.includes(url)) ?? null;

  return (
    <div className={cn("relative overflow-hidden bg-[rgba(16,24,40,.05)]", className)}>
      {current ? (
        <img
          src={current}
          alt={alt}
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setFailed((list) => [...list, current])}
          className={cn("absolute inset-0 h-full w-full", contain ? "object-contain" : "object-cover")}
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center text-[var(--ink-faint)]">{fallback ?? <ImageOff className="h-5 w-5 opacity-60" />}</div>
      )}
    </div>
  );
}

/* ---------- Empty state ---------- */

export function EmptyNote({ title, text }: { title: string; text?: string }) {
  return (
    <div className="rounded-[28px] border border-dashed border-[var(--hair-strong)] px-6 py-14 text-center">
      <div className="display text-[22px] font-semibold tracking-[-0.02em] text-[var(--ink)]">{title}</div>
      {text ? <p className="mx-auto mt-2 max-w-md text-[14px] leading-6 text-[var(--ink-soft)]">{text}</p> : null}
    </div>
  );
}

/* ---------- Sheet ---------- */

const SHEET_WIDTH = {
  sm: "md:max-w-[520px]",
  md: "md:max-w-[720px]",
  lg: "md:max-w-[1040px]"
} as const;

// Full screen on a phone, a centered panel on a desktop. No blur, one hairline, one soft shadow.
export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  label,
  children,
  footer,
  size = "md",
  closeOnEscape = true
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  label?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: keyof typeof SHEET_WIDTH;
  closeOnEscape?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  useEffect(() => {
    if (!open || !closeOnEscape) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, closeOnEscape, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex md:items-center md:justify-center md:p-6" role="dialog" aria-modal="true" aria-label={label ?? (typeof title === "string" ? title : undefined)}>
      <button type="button" aria-label="Закрыть" tabIndex={-1} className="absolute inset-0 hidden cursor-default bg-[rgba(16,24,40,.32)] md:block" onClick={onClose} />
      <div
        className={cn(
          "relative flex h-[100dvh] w-full flex-col bg-white animate-[sheetUp_.26s_cubic-bezier(.2,.8,.2,1)]",
          "md:h-auto md:max-h-[min(92vh,980px)] md:animate-[fadeUp_.18s_ease] md:rounded-[28px] md:shadow-[0_24px_80px_rgba(16,24,40,.16)]",
          SHEET_WIDTH[size]
        )}
      >
        <header className="flex items-start gap-3 border-b border-[var(--hair)] px-4 pb-3 pt-[max(12px,env(safe-area-inset-top))] md:px-6 md:py-4">
          <div className="min-w-0 flex-1 pt-1">
            <div className="display truncate text-[22px] font-semibold tracking-[-0.03em] text-[var(--ink)] md:text-[26px]">{title}</div>
            {subtitle ? <div className="mt-1 truncate text-[13px] text-[var(--ink-soft)]">{subtitle}</div> : null}
          </div>
          <button type="button" onClick={onClose} aria-label="Закрыть" className="-mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--ink-soft)] transition hover:bg-[rgba(29,30,32,.06)] hover:text-[var(--ink)]">
            <X className="h-5 w-5" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 md:px-6 md:py-6">{children}</div>
        {footer ? <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--hair)] px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 md:px-6 md:pb-4">{footer}</footer> : null}
      </div>
    </div>,
    document.body
  );
}

/* ---------- Link button ---------- */

export function LinkButton({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      onClick={(event) => event.stopPropagation()}
      className={cn(
        "inline-flex h-10 min-w-0 items-center justify-center gap-2 rounded-full border border-[var(--hair)] bg-white px-4 text-[13px] font-semibold text-[var(--ink)] transition hover:border-[var(--hair-strong)]",
        className
      )}
    >
      {children}
    </a>
  );
}
