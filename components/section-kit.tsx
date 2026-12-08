"use client";

// Small building blocks shared by the Carousels, Bloggers and Press sections:
// page header, mesh stat tiles, chip rows, search, image box, glass sheet and form fields.

import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowUpRight, ChevronDown, ImageOff, Plus, Search, X } from "lucide-react";
import { useCountUp } from "@/components/use-count-up";
import { coverCandidates } from "@/lib/dropbox-links";
import { cn } from "@/lib/utils";

const stagger = (index: number) => ({ "--i": index }) as CSSProperties;

/* ---------- Page header ---------- */

// Big light title with an optional grey-to-burgundy second line and a small live label above it.
export function PageHead({
  title,
  summary,
  actions,
  sub,
  eyebrow
}: {
  title: string;
  summary?: ReactNode;
  actions?: ReactNode;
  /** Second, two-tone line of the title. */
  sub?: ReactNode;
  /** Small line above the title, with a pulsing dot. */
  eyebrow?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-5 pb-5 pt-6 sm:pb-8 sm:pt-10">
      <div className="min-w-0">
        {eyebrow ? (
          <div className="rv mb-3 flex items-center gap-2.5 text-[13px] font-medium text-[rgba(18,17,19,.62)] sm:mb-4" style={stagger(1)}>
            <span className="dot-live" />
            {eyebrow}
          </div>
        ) : null}
        <h1 className="display rv text-[38px] text-[var(--ink)] sm:text-[60px] lg:text-[68px]" style={stagger(2)}>
          {title}
          {sub ? <span className="display-sub mt-1 text-[24px] tracking-[-0.035em] sm:text-[44px] lg:text-[52px] lg:tracking-[-0.045em]">{sub}</span> : null}
        </h1>
        {summary ? (
          <p className="rv mt-3 text-[14px] leading-5 text-[var(--ink-soft)]" style={stagger(3)}>
            {summary}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="rv flex flex-wrap items-center gap-2" style={stagger(3)}>
          {actions}
        </div>
      ) : null}
    </header>
  );
}

/** Black pill with a burgundy plus: the main "add" action in edit mode. */
export function AddPill({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="group inline-flex h-12 items-center gap-2.5 rounded-full bg-[var(--ink)] pl-5 pr-2 text-[14px] font-medium text-white shadow-[0_10px_24px_-12px_rgba(18,17,19,.7)] transition active:scale-95">
      {label}
      <span className="wine grid h-8 w-8 place-items-center rounded-full transition-transform duration-500 [transition-timing-function:var(--spring)] group-hover:rotate-90">
        <Plus className="h-4 w-4" strokeWidth={2.2} />
      </span>
    </button>
  );
}

/* ---------- Stat tiles ---------- */

// Mesh gradient with grain (see .tile / .t-* in globals.css).
const TILE_CLASS = {
  green: "t-green",
  peach: "t-peach",
  rose: "t-rose",
  white: "t-glass",
  wine: "t-wine",
  sky: "t-sky"
} as const;

export type TileTone = keyof typeof TILE_CLASS;

function TileNumber({ value }: { value: number }) {
  const shown = useCountUp(value);
  return <>{shown}</>;
}

// Soft mesh tile for a key count: light large numeral, small unit, round arrow when it can be pressed.
export function StatTile({
  label,
  shortLabel,
  value,
  unit,
  shortUnit,
  tone = "white",
  active = false,
  onClick,
  index = 0
}: {
  label: string;
  /** Shorter label for narrow phone tiles. */
  shortLabel?: string;
  value: ReactNode;
  unit?: string;
  /** Shorter unit for narrow phone tiles. */
  shortUnit?: string;
  tone?: TileTone;
  active?: boolean;
  onClick?: () => void;
  /** Position in the row, for the staggered entrance. */
  index?: number;
}) {
  const dark = tone === "wine";
  const body = (
    <>
      {onClick ? <span className="sheen" /> : null}
      <div className="flex items-start justify-between gap-2">
        <span className={cn("line-clamp-2 text-[12.5px] font-medium leading-[1.2] sm:line-clamp-1 sm:text-[15px] sm:leading-5", dark ? "text-white/85" : "text-[var(--ink)]")}>
          {shortLabel ? (
            <>
              <span className="sm:hidden">{shortLabel}</span>
              <span className="hidden sm:inline">{label}</span>
            </>
          ) : (
            label
          )}
        </span>
        {onClick ? (
          <span
            aria-hidden
            className={cn(
              "-mr-1 -mt-1 hidden h-9 w-9 shrink-0 place-items-center rounded-full transition-colors sm:grid",
              active ? "bg-[var(--ink)] text-white" : dark ? "bg-white/[.16]" : "bg-white/60"
            )}
          >
            <ArrowUpRight className="arrow-turn h-4 w-4" />
          </span>
        ) : null}
      </div>
      <div className="mt-6 flex min-w-0 flex-col gap-1.5 sm:mt-9 sm:flex-row sm:items-end sm:gap-2.5">
        <span className={cn("num whitespace-nowrap sm:text-[72px]", typeof value === "number" ? "text-[40px]" : "text-[34px]")}>{typeof value === "number" ? <TileNumber value={value} /> : value}</span>
        {/* The unit line is always there on phones, so numbers in a row line up. */}
        <span className={cn("min-w-0 truncate text-[11px] leading-snug sm:mb-1 sm:text-[13px]", !unit && "sm:hidden", dark ? "text-white/65" : "text-[var(--ink-soft)]")}>
          {unit ? (
            shortUnit ? (
              <>
                <span className="sm:hidden">{shortUnit}</span>
                <span className="hidden sm:inline">{unit}</span>
              </>
            ) : (
              unit
            )
          ) : (
            " "
          )}
        </span>
      </div>
    </>
  );
  const className = cn(
    "tile rv flex min-h-[132px] min-w-0 flex-col justify-between rounded-[22px] p-3.5 text-left sm:min-h-[196px] sm:rounded-[28px] sm:p-5",
    TILE_CLASS[tone],
    onClick && "tile-hover group"
  );
  const style = stagger(4 + index);
  return onClick ? (
    <button type="button" onClick={onClick} aria-pressed={active} data-active={active} className={className} style={style}>
      {body}
    </button>
  ) : (
    <div className={className} data-active={active} style={style}>
      {body}
    </div>
  );
}

export function StatTiles({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mb-8 grid grid-cols-3 gap-2 sm:mb-12 sm:gap-4", className)}>{children}</div>;
}

// Round white button with an arrow that turns on hover: "open" on cards.
export function RoundArrow({ onClick, href, label, className }: { onClick?: () => void; href?: string; label: string; className?: string }) {
  const classes = cn("icon-btn group shrink-0 hover:bg-[var(--ink)] hover:text-white", className);
  if (href) {
    return (
      <a href={href} target="_blank" rel="noreferrer" aria-label={label} title={label} className={classes} onClick={(event) => event.stopPropagation()}>
        <ArrowUpRight className="arrow-turn h-4 w-4" />
      </a>
    );
  }
  return (
    <button type="button" aria-label={label} title={label} className={classes} onClick={onClick}>
      <ArrowUpRight className="arrow-turn h-4 w-4" />
    </button>
  );
}

/* ---------- Chips ---------- */

// A row of chips that scrolls sideways on phones and wraps on wide screens.
export function ChipRow({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0", className)}>{children}</div>;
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
  return <span aria-hidden className="inline-block shrink-0 rounded-full" style={{ width: size, height: size, background: color, boxShadow: `0 0 0 3px ${color}22` }} />;
}

// Small soft label with a colored dot: statuses on cards.
export function Tag({ color, children, className }: { color?: string; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn("inline-flex h-7 max-w-full items-center gap-2 rounded-full bg-white/70 px-3 text-[12px] font-medium text-[var(--ink)] shadow-[inset_0_0_0_1px_rgba(18,17,19,.06)]", className)}
      style={color ? { background: `linear-gradient(135deg, ${color}14, ${color}0a)`, boxShadow: `inset 0 0 0 1px ${color}2e` } : undefined}
    >
      {color ? <Dot color={color} size={6} /> : null}
      <span className="truncate">{children}</span>
    </span>
  );
}

/* ---------- Inputs ---------- */

export function SearchField({ value, onChange, placeholder, className }: { value: string; onChange: (value: string) => void; placeholder: string; className?: string }) {
  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-faint)]" />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="field h-11 rounded-full bg-white/80 pl-11 pr-10 text-[16px] shadow-[inset_0_0_0_1px_rgba(18,17,19,.05)] sm:text-[14px]"
        enterKeyHint="search"
      />
      {value ? (
        <button type="button" aria-label="Очистить" onClick={() => onChange("")} className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-[var(--ink-faint)] transition hover:bg-[rgba(18,17,19,.05)] hover:text-[var(--ink)]">
          <X className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}

export function SelectField({ className, children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className={cn("relative", className)}>
      <select {...props} className="field h-11 cursor-pointer appearance-none truncate rounded-full bg-white/80 pl-4 pr-9 text-[16px] shadow-[inset_0_0_0_1px_rgba(18,17,19,.05)] sm:text-[14px]">
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-faint)]" />
    </div>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("grid min-w-0 content-start gap-1.5", className)}>
      <span className="pl-1 text-[13px] font-medium text-[var(--ink-soft)]">
        {label}
        {hint ? <span className="font-normal text-[var(--ink-faint)]"> · {hint}</span> : null}
      </span>
      {children}
    </label>
  );
}

// A titled block inside a form: a soft white plate with a small heading.
export function FormBlock({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="grid gap-4 rounded-[24px] bg-white/70 p-4 shadow-[inset_0_0_0_1px_rgba(18,17,19,.05)] sm:p-5">
      <div>
        <h3 className="text-[15px] font-medium tracking-[-0.01em] text-[var(--ink)]">{title}</h3>
        {note ? <p className="mt-1 text-[13px] leading-5 text-[var(--ink-soft)]">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

// Segmented control with a white thumb that springs to the active option.
export function Segmented<T extends string>({ value, onChange, options, className }: { value: T; onChange: (value: T) => void; options: Array<{ value: T; label: ReactNode }>; className?: string }) {
  const index = Math.max(0, options.findIndex((option) => option.value === value));
  const count = Math.max(1, options.length);
  return (
    <div className={cn("relative inline-grid w-fit rounded-full bg-[rgba(18,17,19,.05)] p-1", className)} style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }} role="radiogroup">
      <span
        aria-hidden
        className="absolute bottom-1 top-1 rounded-full bg-white shadow-[0_1px_2px_rgba(18,17,19,.08),0_4px_12px_-4px_rgba(18,17,19,.15)] transition-[left] duration-500 [transition-timing-function:var(--spring)]"
        style={{ left: `calc(4px + ${index} * (100% - 8px) / ${count})`, width: `calc((100% - 8px) / ${count})` }}
      />
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "relative inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[13px] font-medium transition-colors sm:h-9",
              active ? "text-[var(--ink)]" : "text-[var(--ink-soft)] hover:text-[var(--ink)]"
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/* ---------- Image box ---------- */

// Fixed-size box: the image always fills it (object-cover), loads lazily, fades in and never pushes the layout.
// Dropbox links go through our own site (it answers with the saved copy), then the raw link.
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
    const list = [...coverCandidates(src, { variant: "canvas-512" }), src];
    return Array.from(new Set(list.filter((value): value is string => Boolean(value))));
  }, [src]);
  const [failed, setFailed] = useState<string[]>([]);
  const [loaded, setLoaded] = useState<string | null>(null);
  const current = candidates.find((url) => !failed.includes(url)) ?? null;

  return (
    <div className={cn("relative overflow-hidden bg-[var(--paper-deep,rgba(18,17,19,.05))]", className)}>
      {current ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={current}
          alt={alt}
          loading="lazy"
          decoding="async"
          draggable={false}
          ref={(node) => {
            if (node?.complete && node.naturalWidth > 0 && loaded !== current) setLoaded(current);
          }}
          onLoad={() => setLoaded(current)}
          onError={() => setFailed((list) => [...list, current])}
          className={cn(
            "absolute inset-0 h-full w-full transition-[opacity,transform] duration-300 [transition-timing-function:var(--ease)]",
            contain ? "object-contain" : "object-cover",
            loaded === current ? "opacity-100" : "opacity-0"
          )}
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center text-[var(--ink-faint)]">{fallback ?? <ImageOff className="h-5 w-5 opacity-60" strokeWidth={1.5} />}</div>
      )}
    </div>
  );
}

/* ---------- Empty state ---------- */

export function EmptyNote({ title, text, icon, action }: { title: string; text?: string; icon?: ReactNode; action?: ReactNode }) {
  return (
    <div className="glass noise rv relative mt-2 grid place-items-center overflow-hidden rounded-[28px] px-6 pb-12 pt-12 text-center sm:rounded-[36px] sm:pb-16 sm:pt-16" style={stagger(8)}>
      <span aria-hidden className="pointer-events-none absolute -top-24 left-1/2 h-56 w-56 -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(196,107,127,.22),transparent_70%)] blur-2xl" />
      <span className="grid h-16 w-16 place-items-center rounded-[22px] bg-white/85 text-[var(--wine)] shadow-[inset_0_1px_0_#fff,var(--shadow-1)]">
        {icon ?? <ImageOff className="h-6 w-6" strokeWidth={1.5} />}
      </span>
      <div className="display mt-5 text-[26px] text-[var(--ink)] sm:text-[32px]">{title}</div>
      {text ? <p className="mx-auto mt-2 max-w-[34ch] text-[14px] leading-6 text-[var(--ink-soft)] sm:max-w-md">{text}</p> : null}
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}

/* ---------- Sheet ---------- */

const SHEET_WIDTH = {
  sm: "md:max-w-[520px]",
  md: "md:max-w-[720px]",
  lg: "md:max-w-[1040px]"
} as const;

const EXIT_MS = 260;

// Bottom sheet on the phone, a centered frosted panel on the computer. Springs in, slides away on close.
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
  const [mounted, setMounted] = useState(false); // never on the server: the portal needs document
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      let inner = 0;
      const frame = requestAnimationFrame(() => (inner = requestAnimationFrame(() => setShown(true))));
      // Safety net for background tabs, where animation frames may not run.
      const fallback = window.setTimeout(() => setShown(true), 160);
      return () => {
        cancelAnimationFrame(frame);
        cancelAnimationFrame(inner);
        window.clearTimeout(fallback);
      };
    }
    setShown(false);
    const timer = window.setTimeout(() => setMounted(false), EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [open]);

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

  if (!mounted || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6" role="dialog" aria-modal="true" aria-label={label ?? (typeof title === "string" ? title : undefined)}>
      <button
        type="button"
        aria-label="Закрыть"
        tabIndex={-1}
        className={cn("absolute inset-0 cursor-default bg-[rgba(18,17,19,.3)] backdrop-blur-[14px] transition-opacity duration-300", shown ? "opacity-100" : "opacity-0")}
        onClick={onClose}
      />
      <div
        className={cn(
          "relative flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-[32px] bg-[rgba(244,242,240,.92)] shadow-[inset_0_1px_0_#fff,0_40px_100px_-30px_rgba(18,17,19,.5)] backdrop-blur-[40px] backdrop-saturate-[1.8]",
          "md:max-h-[min(92vh,980px)] md:rounded-[36px]",
          "transition-[transform,opacity] duration-500 [transition-timing-function:var(--spring)]",
          shown ? "translate-y-0 opacity-100 md:scale-100" : "translate-y-full md:translate-y-6 md:scale-[.96] md:opacity-0",
          SHEET_WIDTH[size]
        )}
      >
        <div className="mx-auto mb-0.5 mt-2.5 h-[5px] w-10 shrink-0 rounded-full bg-[rgba(18,17,19,.15)] md:hidden" />
        <header className="flex items-start gap-3 px-5 pb-3 pt-2 md:px-7 md:pb-4 md:pt-6">
          <div className="min-w-0 flex-1 pt-1">
            <div className="display line-clamp-3 text-[23px] leading-[1.08] text-[var(--ink)] md:line-clamp-2 md:text-[30px]">{title}</div>
            {subtitle ? <div className="mt-1.5 line-clamp-2 text-[13px] leading-5 text-[var(--ink-soft)] md:truncate">{subtitle}</div> : null}
          </div>
          <button type="button" onClick={onClose} aria-label="Закрыть" className="icon-btn h-10 w-10 shrink-0 bg-white/80">
            <X className="h-[18px] w-[18px]" />
          </button>
        </header>
        <div
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-1 [-webkit-overflow-scrolling:touch] md:px-7 md:pb-7 [&_.field]:text-[16px] md:[&_.field]:text-[15px]"
          style={footer ? { paddingBottom: 20 } : { paddingBottom: "max(20px, calc(env(safe-area-inset-bottom) + 12px))" }}
        >
          {children}
        </div>
        {footer ? (
          <footer className="flex items-center justify-end gap-2 border-t border-[var(--hair)] bg-white/70 px-4 pt-3 backdrop-blur-xl md:px-7 md:pb-4 [&>*]:min-h-12 [&>*]:flex-1 md:[&>*]:min-h-0 md:[&>*]:flex-none" style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}>
            {footer}
          </footer>
        ) : null}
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
        "group inline-flex h-10 min-w-0 items-center justify-center gap-2 rounded-full bg-white/80 px-4 text-[13px] font-medium text-[var(--ink)] shadow-[inset_0_0_0_1px_rgba(18,17,19,.06)] transition-all duration-300 [transition-timing-function:var(--ease)] hover:bg-white hover:shadow-[inset_0_0_0_1px_rgba(18,17,19,.1),var(--shadow-1)] active:scale-[.97]",
        className
      )}
    >
      {children}
    </a>
  );
}
