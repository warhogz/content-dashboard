import { CardTypeRow } from "@/lib/types";

export function TypeBadge({ type }: { type?: Pick<CardTypeRow, "title"> }) {
  return <span className="frost inline-flex h-7 items-center rounded-full px-3 text-[12px] font-medium text-[var(--ink-soft)]">{type?.title || "Без типа"}</span>;
}
