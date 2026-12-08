"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

const EXIT_MS = 260;

// Bottom sheet on the phone, centered glass panel on the computer.
// Stays mounted for a moment after closing so it can slide away.
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  className,
  bare = false
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  /** No header bar: the content draws its own close button. */
  bare?: boolean;
}) {
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);
  // Swipe down on the grab handle closes the sheet on the phone.
  const [drag, setDrag] = useState(0);
  const dragStart = useRef<{ y: number; t: number } | null>(null);

  const onDragStart = (event: ReactPointerEvent<HTMLDivElement>) => {
    dragStart.current = { y: event.clientY, t: event.timeStamp };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onDragMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragStart.current) return;
    setDrag(Math.max(0, event.clientY - dragStart.current.y));
  };
  const onDragEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = dragStart.current;
    dragStart.current = null;
    if (!start) return;
    const distance = event.clientY - start.y;
    const speed = distance / Math.max(1, event.timeStamp - start.t);
    setDrag(0);
    if (distance > 110 || (distance > 30 && speed > 0.6)) onClose();
  };

  useEffect(() => {
    if (open) {
      setMounted(true);
      const frame = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
      return () => cancelAnimationFrame(frame);
    }
    setShown(false);
    const timer = window.setTimeout(() => setMounted(false), EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!mounted || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true">
      <button
        type="button"
        aria-label="Закрыть"
        className={cn(
          "absolute inset-0 bg-[rgba(18,17,19,.3)] backdrop-blur-[14px] transition-opacity duration-300",
          shown ? "opacity-100" : "opacity-0"
        )}
        onClick={onClose}
      />
      <div
        className={cn(
          "relative flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-[32px] bg-[rgba(255,255,255,.9)] shadow-[inset_0_1px_0_#fff,0_40px_100px_-30px_rgba(18,17,19,.5)] backdrop-blur-[40px] backdrop-saturate-[1.8] sm:max-w-xl sm:rounded-[36px]",
          "transition-[transform,opacity] duration-500 [transition-timing-function:var(--spring)]",
          shown ? "translate-y-0 opacity-100 sm:scale-100" : "translate-y-full opacity-100 sm:translate-y-6 sm:scale-[.96] sm:opacity-0",
          drag ? "!transition-none" : "",
          className
        )}
        style={drag ? { transform: `translateY(${drag}px)` } : undefined}
      >
        <div
          className="absolute left-16 right-16 top-0 z-20 flex h-8 cursor-grab touch-none justify-center pt-2.5 sm:hidden"
          onPointerDown={onDragStart}
          onPointerMove={onDragMove}
          onPointerUp={onDragEnd}
          onPointerCancel={onDragEnd}
          aria-hidden
        >
          <span className="h-[5px] w-10 rounded-full bg-[rgba(18,17,19,.18)]" />
        </div>
        <div className="h-4 shrink-0 sm:hidden" />
        {bare ? (
          <button
            type="button"
            onClick={onClose}
            className="icon-btn absolute right-4 top-5 z-10 h-10 w-10 bg-white/80 backdrop-blur sm:top-4"
            aria-label="Закрыть"
          >
            <X className="h-[18px] w-[18px]" />
          </button>
        ) : (
          <div className="flex items-center gap-3 px-6 pb-3 pt-3 sm:pt-5">
            <div className="min-w-0 flex-1 truncate text-[20px] font-medium tracking-[-0.03em]">{title}</div>
            <button type="button" onClick={onClose} className="icon-btn h-10 w-10 shadow-none" aria-label="Закрыть" style={{ background: "rgba(18,17,19,.05)" }}>
              <X className="h-[18px] w-[18px]" />
            </button>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain" style={footer ? undefined : { paddingBottom: "env(safe-area-inset-bottom)" }}>
          {children}
        </div>
        {footer ? (
          <div className="border-t border-[var(--hair)] bg-white/60 px-5 py-3" style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}>
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body
  );
}
