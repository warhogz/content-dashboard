"use client";

import type { ReactNode } from "react";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const WIDTH = {
  sm: "sm:max-w-[520px]",
  md: "sm:max-w-[720px]",
  lg: "sm:max-w-[1000px]"
} as const;

// The new glass sheet (bottom sheet on a phone, centered panel on a computer) with a title,
// a short line under it and an optional row of buttons at the bottom.
export function CarouselSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  size = "md",
  closeOnEscape = true
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: keyof typeof WIDTH;
  closeOnEscape?: boolean;
}) {
  return (
    <Sheet
      open={open}
      // While a confirm dialog is open on top, Escape and a click outside must not close this sheet.
      onClose={closeOnEscape ? onClose : () => undefined}
      bare
      className={WIDTH[size]}
      footer={footer ? <div className="flex flex-wrap items-center justify-end gap-2 [&>*]:h-12 [&>*]:flex-1 sm:[&>*]:h-10 sm:[&>*]:flex-none">{footer}</div> : undefined}
    >
      <div className={cn("px-5 pt-4 sm:px-7 sm:pt-7", footer ? "pb-6" : "pb-[max(24px,env(safe-area-inset-bottom))]")}>
        <header className="mb-5 pr-14 sm:mb-6">
          <h2 className="text-[24px] font-medium leading-tight tracking-[-0.035em] sm:text-[28px]">{title}</h2>
          {subtitle ? <p className={cn("mt-1 text-[13px] text-[var(--ink-soft)]")}>{subtitle}</p> : null}
        </header>
        {children}
      </div>
    </Sheet>
  );
}
