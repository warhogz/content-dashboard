"use client";

import { CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PlanPlace } from "@/lib/plan/placed";

const MONTHS_SHORT = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
const MONTHS_GEN = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

/**
 * «В плане · 18 дек» on a reel or carousel card.
 * Wine while the day is ahead (or today); once the day has passed and it is still not marked published, it glows red.
 * Once published, a passed day is not shown: the published mark says it all.
 * Nor is a passed day where it was only a backup: a backup is not meant to come out.
 */
export function PlanBadge({ place, published, className }: { place: PlanPlace | null | undefined; published: boolean; className?: string }) {
  if (!place || (place.past && (published || place.backup))) return null;
  const date = place.today ? "сегодня" : `${place.day} ${MONTHS_SHORT[place.month]}`;
  const late = place.past;
  const title = late
    ? `В плане было на ${place.day} ${MONTHS_GEN[place.month]}, но не отмечено опубликованным`
    : `В плане${place.backup ? " запасным" : ""} на ${place.today ? "сегодня" : `${place.day} ${MONTHS_GEN[place.month]}`}`;
  return (
    <span
      title={title}
      className={cn(
        "inline-flex h-6 w-fit max-w-full shrink-0 items-center gap-1 rounded-full px-2 text-[11px] font-medium text-white sm:h-[26px] sm:gap-1.5 sm:px-2.5 sm:text-[12px]",
        late
          ? "bg-[linear-gradient(135deg,#c93a44,#e36b5b)] [animation:planLate_2.4s_ease-in-out_infinite]"
          : place.backup
            ? "frost !text-[var(--ink)]"
            : "bg-[image:var(--wine-grad)] shadow-[0_6px_14px_-6px_rgba(110,38,57,.65)]",
        className
      )}
    >
      {late ? <i className="h-1.5 w-1.5 shrink-0 rounded-full bg-white [animation:twinkle_1.6s_ease-in-out_infinite]" /> : <CalendarDays className="h-3 w-3 shrink-0" strokeWidth={2} />}
      <span className="truncate">
        <span className="hidden sm:inline">{late ? "Было в плане · " : place.backup ? "Запасной · " : "В плане · "}</span>
        {date}
      </span>
    </span>
  );
}
