import { StatusRow } from "@/lib/types";

export function StatusBadge({ status }: { status?: Pick<StatusRow, "title" | "color"> }) {
  const color = status?.color || "#8f3a50";

  return (
    <span className="frost inline-flex h-7 items-center gap-2 rounded-full px-3 text-[12px] font-medium text-[var(--ink)]">
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color, boxShadow: `0 0 0 3px ${color}22` }} />
      {status?.title || "Без статуса"}
    </span>
  );
}
