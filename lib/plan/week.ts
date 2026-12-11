import { parseSlotKey, slotDate, type PlanCard, type PlanSlots } from "@/lib/plan/board";
import { plannerDayOrder, toIsoDate } from "@/lib/plan/dates";
import { todayDate } from "@/lib/time";
import type { ProjectKey } from "@/lib/types";

const SHORT_DAYS = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];

export type WeekDay = { iso: string; label: string; today: boolean; card: PlanCard | null };

/**
 * The plan days (Mon–Fri) of this week, or of next week once Friday is over,
 * with the main reel planned for each day.
 */
export function upcomingPlanWeek(slots: PlanSlots, cards: Record<string, PlanCard>, account: ProjectKey, now: Date): WeekDay[] {
  const today = todayDate(now);
  const weekday = today.getDay(); // 0 = Sunday
  const offsetToMonday = weekday === 0 ? 1 : weekday === 6 ? 2 : 1 - weekday;
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offsetToMonday);

  const byDate = new Map<string, string>();
  for (const [key, cardId] of Object.entries(slots)) {
    const ref = parseSlotKey(key);
    if (ref.account !== account || ref.pos !== 0) continue;
    const date = slotDate(ref);
    if (date) byDate.set(toIsoDate(date), cardId);
  }

  const todayIso = toIsoDate(today);
  return plannerDayOrder.map((_day, shift) => {
    const date = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + shift);
    const iso = toIsoDate(date);
    const cardId = byDate.get(iso);
    return { iso, label: `${SHORT_DAYS[date.getDay()]} ${date.getDate()}`, today: iso === todayIso, card: cardId ? cards[cardId] ?? null : null };
  });
}
