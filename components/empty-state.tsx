import { ImageOff } from "lucide-react";

export function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="glass noise grid place-items-center rounded-[32px] px-6 py-14 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-full bg-white/80 text-[var(--ink-faint)] shadow-[var(--shadow-1)]">
        <ImageOff className="h-6 w-6" strokeWidth={1.5} />
      </span>
      <div className="display mt-5 text-[26px]">{title}</div>
      <p className="mx-auto mt-2 max-w-md text-[14px] leading-6 text-[var(--ink-soft)]">{description}</p>
    </div>
  );
}
