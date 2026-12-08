import * as React from "react";
import { cn } from "@/lib/utils";

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "default" | "secondary" | "ghost" | "destructive" | "outline" | "accent";
  size?: "sm" | "md" | "lg" | "icon";
};

const variantClasses: Record<NonNullable<ButtonProps["variant"]>, string> = {
  default: "bg-[var(--ink)] text-white hover:bg-black",
  accent: "bg-[var(--burgundy)] text-white hover:brightness-110",
  secondary: "border border-[var(--hair)] bg-white text-[var(--ink)] hover:border-[var(--hair-strong)]",
  outline: "border border-[var(--hair-strong)] bg-transparent text-[var(--ink)] hover:bg-white",
  ghost: "bg-transparent text-[var(--ink-soft)] hover:bg-[rgba(29,30,32,.05)] hover:text-[var(--ink)]",
  destructive: "bg-[#b42318] text-white hover:brightness-110"
};

const sizeClasses: Record<NonNullable<ButtonProps["size"]>, string> = {
  sm: "h-9 px-3.5 text-[13px]",
  md: "h-10 px-4 text-sm",
  lg: "h-12 px-5 text-[15px]",
  icon: "h-10 w-10"
};

export function Button({ className, variant = "default", size = "md", type = "button", style, ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-2 rounded-xl font-semibold transition duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45",
        variantClasses[variant],
        sizeClasses[size],
        className
      )}
      style={style}
      {...props}
    />
  );
}
