"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ExternalLink } from "lucide-react";
import { useCarouselStore } from "@/components/carousels/carousel-context";
import { CarouselStatusSelect } from "@/components/carousels/carousel-card";
import { CarouselCover, CarouselStatusBadge, FlagChip, attentionStyle } from "@/components/carousels/carousel-parts";
import { CAROUSEL_LINKS, daysInStatus, formatCarouselNumber, formatShortDate } from "@/lib/carousels";
import { CarouselRow } from "@/lib/types";

type SortKey = "number" | "status" | "days" | "publish_on" | "created_on";

const COLUMNS: Array<{ key: SortKey | null; label: string; className?: string }> = [
  { key: null, label: "" },
  { key: "number", label: "№" },
  { key: null, label: "Название" },
  { key: "status", label: "Статус" },
  { key: null, label: "Чего не хватает" },
  { key: "days", label: "Дней", className: "text-right" },
  { key: "created_on", label: "Создана" },
  { key: "publish_on", label: "Публикация" },
  { key: null, label: "Ссылки" }
];

export function CarouselTable({ carousels }: { carousels: CarouselRow[] }) {
  const store = useCarouselStore();
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "number", dir: 1 });

  const rows = useMemo(() => {
    const statusOrder = (row: CarouselRow) => store.statusById.get(row.status_id)?.sort_order ?? 999;
    const value = (row: CarouselRow): number | string => {
      switch (sort.key) {
        case "status":
          return statusOrder(row);
        case "days":
          return daysInStatus(row, store.now);
        case "publish_on":
          return row.publish_on || (sort.dir === 1 ? "9999" : "");
        case "created_on":
          return row.created_on || "";
        default:
          return row.number;
      }
    };
    return [...carousels].sort((a, b) => {
      const va = value(a);
      const vb = value(b);
      if (va === vb) return a.number - b.number;
      return (va < vb ? -1 : 1) * sort.dir;
    });
  }, [carousels, sort, store.now, store.statusById]);

  const toggleSort = (key: SortKey) => setSort((current) => (current.key === key ? { key, dir: current.dir === 1 ? -1 : 1 } : { key, dir: 1 }));

  return (
    <div className="overflow-x-auto rounded-[28px] border" style={{ borderColor: "var(--theme-border)", background: "var(--theme-surface)", boxShadow: "var(--theme-shadow-lift)" }}>
      <table className="w-full min-w-[980px] border-collapse text-sm">
        <thead>
          <tr style={{ color: "var(--theme-text-muted)" }}>
            {COLUMNS.map((column, index) => (
              <th key={index} className={`border-b px-3 py-3 text-left text-[11px] font-medium uppercase tracking-[0.16em] ${column.className || ""}`} style={{ borderColor: "var(--theme-border)" }}>
                {column.key ? (
                  <button type="button" className="inline-flex items-center gap-1 uppercase transition hover:text-[var(--theme-text)]" onClick={() => toggleSort(column.key as SortKey)}>
                    {column.label}
                    {sort.key === column.key ? sort.dir === 1 ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" /> : null}
                  </button>
                ) : (
                  column.label
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((carousel) => {
            const days = daysInStatus(carousel, store.now);
            const highlight = carousel.flags.length ? attentionStyle(carousel.flags).borderColor : undefined;
            return (
              <tr
                key={carousel.id}
                className="cursor-pointer transition hover:bg-[var(--theme-surface-soft)]"
                style={{ boxShadow: highlight ? `inset 3px 0 0 ${highlight}` : undefined, opacity: carousel.is_archived || carousel.is_hidden ? 0.6 : 1 }}
                onClick={() => store.open(carousel)}
              >
                <td className="border-b px-3 py-2" style={{ borderColor: "var(--theme-border-soft)" }}>
                  <CarouselCover key={carousel.cover_url || "none"} src={carousel.cover_url} alt={carousel.title} className="aspect-[4/5] w-10" rounded="rounded-lg" small />
                </td>
                <td className="border-b px-3 py-2 text-base font-semibold tabular-nums" style={{ borderColor: "var(--theme-border-soft)", color: "var(--theme-text)" }}>
                  {formatCarouselNumber(carousel.number)}
                </td>
                <td className="border-b px-3 py-2" style={{ borderColor: "var(--theme-border-soft)" }}>
                  <div className="font-medium" style={{ color: "var(--theme-text)" }}>
                    {carousel.title}
                  </div>
                  {carousel.project ? (
                    <div className="text-xs" style={{ color: "var(--theme-text-muted)" }}>
                      {carousel.project}
                    </div>
                  ) : null}
                </td>
                <td className="border-b px-3 py-2" style={{ borderColor: "var(--theme-border-soft)" }}>
                  {store.editable ? <CarouselStatusSelect carousel={carousel} /> : <CarouselStatusBadge status={store.statusById.get(carousel.status_id)} />}
                </td>
                <td className="border-b px-3 py-2" style={{ borderColor: "var(--theme-border-soft)" }}>
                  <div className="flex max-w-[260px] flex-wrap gap-1">
                    {carousel.flags.map((flag) => (
                      <FlagChip key={flag} flag={flag} />
                    ))}
                  </div>
                </td>
                <td className="border-b px-3 py-2 text-right tabular-nums" style={{ borderColor: "var(--theme-border-soft)", color: days > 7 ? "#f97316" : "var(--theme-text-muted)" }}>
                  {days}
                </td>
                <td className="border-b px-3 py-2 whitespace-nowrap" style={{ borderColor: "var(--theme-border-soft)", color: "var(--theme-text-muted)" }}>
                  {formatShortDate(carousel.created_on)}
                </td>
                <td className="border-b px-3 py-2 whitespace-nowrap" style={{ borderColor: "var(--theme-border-soft)", color: "var(--theme-text-muted)" }}>
                  {carousel.published_at ? `вышла ${formatShortDate(carousel.published_at)}` : formatShortDate(carousel.publish_on) || "—"}
                </td>
                <td className="border-b px-3 py-2" style={{ borderColor: "var(--theme-border-soft)" }}>
                  <div className="flex gap-1.5" onClick={(event) => event.stopPropagation()}>
                    {CAROUSEL_LINKS.filter((link) => carousel[link.key]).map((link) => (
                      <a
                        key={link.key}
                        href={carousel[link.key] || "#"}
                        target="_blank"
                        rel="noreferrer"
                        title={link.label}
                        className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] transition hover:bg-[var(--theme-surface-strong)]"
                        style={{ borderColor: "var(--theme-border)", color: "var(--theme-text)" }}
                      >
                        {link.short}
                        <ExternalLink className="h-3 w-3 opacity-60" />
                      </a>
                    ))}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
