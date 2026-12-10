import { planLibrary, toPlanCard, slotKey, type PlanCard, type PlanSnapshot, type SlotPos } from "@/lib/plan/board";
import { monthKeyFromSortDate } from "@/lib/plan/dates";
import { getPreviewPlanSnapshot } from "@/lib/plan/preview";
import { createSupabaseServerClient, hasSupabase } from "@/lib/supabase/server";
import type { PlannedDay, PlannedWeek, ProjectKey } from "@/lib/types";

const CARD_SELECT = [
  "id",
  "title",
  "project_key",
  "thumbnail_url",
  "link",
  "project_name",
  "room_zone",
  "is_archived",
  "created_at",
  "published_at",
  "ref_url",
  "notes",
  "type:card_types(title, slug)",
  "status:statuses!cards_status_id_fkey(slug)"
].join(", ");

type WeekRow = { id: string; project_key: string; month_sort_date: string; week_key: string };
type EntryRow = { plan_week_id: string; card_id: string; day_key: string; role: string; position: number };

/**
 * The whole plan of both accounts (the account switch is client-side), plus — for the editor —
 * the library of reels that can be planned (see planLibrary: not posted yet, «Корзина» included, not hidden).
 */
export async function getPlanSnapshot({ withLibrary }: { withLibrary: boolean }): Promise<PlanSnapshot> {
  if (!hasSupabase()) return getPreviewPlanSnapshot(withLibrary);

  const supabase = await createSupabaseServerClient();
  if (!supabase) return getPreviewPlanSnapshot(withLibrary);

  const [weeksResult, entriesResult, libraryResult] = await Promise.all([
    supabase.from("plan_weeks").select("id, project_key, month_sort_date, week_key"),
    supabase.from("plan_entries").select("plan_week_id, card_id, day_key, role, position"),
    withLibrary
      ? supabase
          .from("cards")
          .select(CARD_SELECT)
          .not("is_hidden", "is", true)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as unknown[], error: null })
  ]);

  for (const result of [weeksResult, entriesResult, libraryResult]) {
    if (result.error) console.error("Plan query failed", result.error);
  }

  const cards: Record<string, PlanCard> = {};
  for (const row of libraryResult.data ?? []) {
    const card = toPlanCard(row as Record<string, unknown>);
    cards[card.id] = card;
  }
  const library = planLibrary(Object.values(cards));

  const weeks = new Map<string, WeekRow>();
  for (const row of (weeksResult.data ?? []) as WeekRow[]) weeks.set(row.id, row);
  const entries = (entriesResult.data ?? []) as EntryRow[];

  // Planned cards that are not in the library (in trash, hidden, or the public page) are fetched separately.
  const missing = Array.from(new Set(entries.map((entry) => entry.card_id).filter((id) => id && !cards[id])));
  if (missing.length) {
    const { data, error } = await supabase.from("cards").select(CARD_SELECT).in("id", missing);
    if (error) console.error("Plan cards query failed", error);
    for (const row of data ?? []) {
      const card = toPlanCard(row as unknown as Record<string, unknown>);
      cards[card.id] = card;
    }
  }

  const slots: Record<string, string> = {};
  for (const entry of entries) {
    const week = weeks.get(entry.plan_week_id);
    if (!week || !cards[entry.card_id]) continue;
    const pos = (entry.role === "main" ? 0 : Number(entry.position)) as SlotPos;
    if (pos !== 0 && pos !== 1 && pos !== 2) continue;
    slots[
      slotKey({
        account: (week.project_key === "mena" ? "mena" : "main") as ProjectKey,
        month: monthKeyFromSortDate(String(week.month_sort_date)),
        week: week.week_key as PlannedWeek,
        day: entry.day_key as PlannedDay,
        pos
      })
    ] = entry.card_id;
  }

  return { slots, cards, library };
}
