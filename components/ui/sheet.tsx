"use client";

import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

// Bottom sheet on the phone, centered panel on the computer.
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  className
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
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

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true">
      <button type="button" aria-label="Закрыть" className="absolute inset-0 bg-[rgba(29,30,32,.42)]" onClick={onClose} />
      <div
        className={cn(
          "relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[28px] bg-[var(--card)] shadow-[0_24px_80px_rgba(0,0,0,.18)] [animation:sheetUp_.22s_ease-out] sm:max-w-xl sm:rounded-[28px] sm:[animation:fadeUp_.18s_ease-out]",
          className
        )}
      >
        <div className="flex items-center gap-3 border-b border-[var(--hair)] px-5 py-3.5">
          <div className="min-w-0 flex-1 truncate text-[17px] font-semibold tracking-[-0.02em]">{title}</div>
          <button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[rgba(29,30,32,.06)]" aria-label="Закрыть">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
        {footer ? (
          <div className="border-t border-[var(--hair)] px-5 py-3" style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}>
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body
  );
}
