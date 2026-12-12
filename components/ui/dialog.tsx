"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  className
}: React.PropsWithChildren<{ open: boolean; onOpenChange: (open: boolean) => void; title: string; description?: string; className?: string }>) {
  React.useEffect(() => {
    // Caught first, so Escape closes only this window and not the sheet under it.
    const onEsc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onOpenChange(false);
    };
    if (open) window.addEventListener("keydown", onEsc, true);
    return () => window.removeEventListener("keydown", onEsc, true);
  }, [open, onOpenChange]);

  if (!open || typeof document === "undefined") return null;

  // Portal to <body>: <main> is its own stacking context (z-index: 1) and would sit under the sticky topbar.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <button aria-label="Закрыть" className="absolute inset-0 bg-[rgba(18,17,19,.3)] backdrop-blur-[14px] [animation:fadeIn_.3s_ease_both]" onClick={() => onOpenChange(false)} />
      <div className={cn("relative z-10 w-full px-0 sm:max-w-4xl sm:px-4", className)}>
        <div className="overflow-hidden rounded-t-[32px] bg-[rgba(255,255,255,.92)] shadow-[inset_0_1px_0_#fff,0_40px_100px_-30px_rgba(18,17,19,.5)] backdrop-blur-[40px] [animation:sheetUp_.45s_var(--spring)_both] sm:rounded-[32px] sm:[animation:popIn_.45s_var(--spring)_both]">
          <div className="flex items-start justify-between gap-4 px-6 pb-2 pt-5">
            <div>
              <h2 className="text-[20px] font-medium tracking-[-0.03em]">
                {title}
              </h2>
              {description ? (
                <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--ink-soft)]">
                  {description}
                </p>
              ) : null}
            </div>
            <Button variant="ghost" size="icon" onClick={() => onOpenChange(false)}>
              <X className="h-4 w-4" />
            </Button>
          </div>
          <div className="max-h-[85vh] overflow-y-auto p-5 sm:p-6">{children}</div>
        </div>
      </div>
    </div>,
    document.body
  );
}
