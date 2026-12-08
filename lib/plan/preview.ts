import { getMockData } from "@/lib/mock-data";
import { applySet, toPlanCard, type PlanCard, type PlanSnapshot, type SlotPos } from "@/lib/plan/board";
import { plannerDayOrder, planWeekOfDate, toIsoDate } from "@/lib/plan/dates";
import type { ProjectKey } from "@/lib/types";
import { todayDate } from "@/lib/time";

// Local preview without Supabase: a small plan built from the demo reels so both pages can be tried out.
export function getPreviewPlanSnapshot(withLibrary: boolean): PlanSnapshot {
  const cards: Record<string, PlanCard> = {};
  for (const raw of getMockData().cards) {
    const card = toPlanCard(raw as unknown as Record<string, unknown>);
    cards[card.id] = card;
  }

  const current = planWeekOfDate(toIsoDate(todayDate()));
  let slots = {};
  const fill = (account: ProjectKey, ids: string[], pos: SlotPos) => {
    const usable = ids.filter((id) => cards[id] && !cards[id].is_archived);
    plannerDayOrder.forEach((day, index) => {
      const id = usable[index % usable.length];
      if (id && (pos === 0 || index % 2 === 0)) slots = applySet(slots, { account, month: current.month, week: current.week, day, pos }, id);
    });
  };

  const main = Object.values(cards).filter((card) => card.project_key === "main").map((card) => card.id);
  fill("main", main.slice(0, 4), 0);
  fill("main", main.slice(4), 1);
  fill("mena", Object.values(cards).filter((card) => card.project_key === "mena").map((card) => card.id), 0);

  const library = withLibrary
    ? Object.values(cards)
        .filter((card) => !card.is_archived)
        .sort((a, b) => ((a.created_at || "") < (b.created_at || "") ? 1 : -1))
        .map((card) => card.id)
    : [];

  return { slots, cards, library };
}
