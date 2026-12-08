"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ExternalLink } from "lucide-react";
import { useCarouselStore } from "@/components/carousels/carousel-context";
import { CarouselStatusSelect } from "@/components/carousels/carousel-card";
import { ATTENTION_COLOR, CarouselCover, CarouselStatusBadge, FlagChip, attentionColor } from "@/components/carousels/carousel-parts";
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

  const cell = "border-b border-[var(--hair-soft)] px-3 py-2.5 align-middle";

  return (
    <div className="overflow-x-auto rounded-[28px] bg-white shadow-[0_1px_2px_rgba(16,24,40,.04),0_8px_24px_rgba(16,24,40,.05)]">
      <table className="w-full min-w-[980px] border-collapse text-[14px]">
        <thead>
          <tr>
            {COLUMNS.map((column, index) => (
              <th key={index} className={`eyebrow border-b border-[var(--hair)] px-3 py-3 text-left font-semibold ${column.className || ""}`}>
                {column.key ? (
                  <button type="button" className="inline-flex items-center gap-1 transition hover:text-[var(--ink)]" onClick={() => toggleSort(column.key as SortKey)}>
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
            const attention = attentionColor(carousel.flags);
            return (
              <tr
                key={carousel.id}
                className="cursor-pointer transition-colors hover:bg-[rgba(16,24,40,.025)]"
                style={{ boxShadow: attention ? `inset 3px 0 0 ${attention}` : undefined, opacity: carousel.is_archived || carousel.is_hidden ? 0.6 : 1 }}
                onClick={() => store.open(carousel)}
              >
                <td className={cell}>
                  <CarouselCover src={carousel.cover_url} alt={carousel.title} className="aspect-[4/5] w-10 rounded-[10px]" />
                </td>
                <td className={`${cell} text-[16px] font-bold tracking-[-0.03em] tabular-nums text-[var(--ink)]`}>{formatCarouselNumber(carousel.number)}</td>
                <td className={cell}>
                  <div className="font-bold text-[var(--ink)]">{carousel.title}</div>
                  {carousel.project ? <div className="text-[12px] text-[var(--ink-soft)]">{carousel.project}</div> : null}
                </td>
                <td className={cell}>{store.editable ? <CarouselStatusSelect carousel={carousel} /> : <CarouselStatusBadge status={store.statusById.get(carousel.status_id)} />}</td>
                <td className={cell}>
                  <div className="flex max-w-[260px] flex-wrap gap-1">
                    {carousel.flags.map((flag) => (
                      <FlagChip key={flag} flag={flag} />
                    ))}
                  </div>
                </td>
                <td className={`${cell} text-right tabular-nums`} style={{ color: days > 7 ? ATTENTION_COLOR : "var(--ink-faint)" }}>
                  {days}
                </td>
                <td className={`${cell} whitespace-nowrap text-[var(--ink-soft)]`}>{formatShortDate(carousel.created_on)}</td>
                <td className={`${cell} whitespace-nowrap text-[var(--ink-soft)]`}>
                  {carousel.published_at ? `вышла ${formatShortDate(carousel.published_at)}` : formatShortDate(carousel.publish_on) || "—"}
                </td>
                <td className={cell}>
                  <div className="flex gap-1.5" onClick={(event) => event.stopPropagation()}>
                    {CAROUSEL_LINKS.filter((link) => carousel[link.key]).map((link) => (
                      <a
                        key={link.key}
                        href={carousel[link.key] || "#"}
                        target="_blank"
                        rel="noreferrer"
                        title={link.label}
                        className="inline-flex h-7 items-center gap-1 rounded-full bg-[rgba(16,24,40,.05)] px-2.5 text-[12px] font-semibold text-[var(--ink)] transition hover:border-[var(--hair-strong)]"
                      >
                        {link.short}
                        <ExternalLink className="h-3 w-3 opacity-50" />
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
