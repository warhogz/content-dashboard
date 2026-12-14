"use server";

import { carouselItemId, carouselUuid, isCarouselItem } from "@/lib/plan/board";
import { isValidMonthKey, monthKeyToLabel } from "@/lib/plan/dates";
import { createSupabaseServiceClient, hasSupabase } from "@/lib/supabase/server";
import type { PlannedDay, PlannedWeek, ProjectKey } from "@/lib/types";

/*
  Plan edits. The editor updates the screen right away and calls these in the background,
  so they do not revalidate pages (that would re-render the whole editor after every click).
  Pages read the plan fresh on every visit anyway.
*/

export type PlanActionResult = { ok: true } | { ok: false; message: string; preview?: boolean };

export type PlanSlotInput = { account: ProjectKey; month: string; week: PlannedWeek; day: PlannedDay; pos: 0 | 1 | 2 };

type Writer = NonNullable<ReturnType<typeof createSupabaseServiceClient>>;

const WEEKS: PlannedWeek[] = ["week_1", "week_2", "week_3", "week_4", "week_5"];
const DAYS: PlannedDay[] = ["monday", "tuesday", "wednesday", "thursday", "friday"];

function fail(message: string): PlanActionResult {
  return { ok: false, message };
}

async function getWriter(): Promise<{ error: PlanActionResult; supabase?: undefined } | { error?: undefined; supabase: Writer }> {
  if (!hasSupabase()) {
    return { error: { ok: false, preview: true, message: "Локальный просмотр: изменения не сохраняются в базе" } };
  }

  // By the owner's choice the plan is edited without signing in (page /plan), like the «Опубликовано» mark.
  // Only plan slots change here: every input is checked by validSlot / validWeekInput, cards are never touched.

  const supabase = createSupabaseServiceClient();
  if (!supabase) return { error: fail("Нет ключа SUPABASE_SERVICE_ROLE_KEY") };
  return { supabase };
}

function validWeekInput(input: { account: string; month: string; week: string }) {
  return (input.account === "main" || input.account === "mena") && isValidMonthKey(input.month) && WEEKS.includes(input.week as PlannedWeek);
}

function validSlot(slot: PlanSlotInput) {
  return validWeekInput(slot) && DAYS.includes(slot.day) && (slot.pos === 0 || slot.pos === 1 || slot.pos === 2);
}

function roleOf(pos: number) {
  return pos === 0 ? "main" : "alternative";
}

async function findWeekId(supabase: Writer, account: ProjectKey, month: string, week: PlannedWeek, create: boolean) {
  const sortDate = `${month}-01`;
  const existing = await supabase
    .from("plan_weeks")
    .select("id")
    .eq("project_key", account)
    .eq("month_sort_date", sortDate)
    .eq("week_key", week)
    .maybeSingle();

  if (existing.error) throw new Error(existing.error.message);
  if (existing.data?.id) return existing.data.id as string;
  if (!create) return null;

  const inserted = await supabase
    .from("plan_weeks")
    .insert({ project_key: account, month_label: monthKeyToLabel(month), month_sort_date: sortDate, week_key: week })
    .select("id")
    .single();

  if (inserted.error || !inserted.data?.id) throw new Error(inserted.error?.message || "Не удалось создать неделю");
  return inserted.data.id as string;
}

/*
  A slot holds a card id or, for a System Carousel, "c:<uuid>" (see lib/plan/board.ts).
  In the table that is card_id or carousel_id. carousel_id appears after supabase/add-plan-carousels.sql,
  so entries are read with "*" and carousel_id is only written for carousels: reels keep working before that SQL.
*/
type Entry = { id: string; card_id: string | null; carousel_id?: string | null };
type Column = "card_id" | "carousel_id";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function columnOf(itemId: string): { column: Column; value: string } {
  if (!isCarouselItem(itemId)) return { column: "card_id", value: itemId };
  const value = carouselUuid(itemId);
  if (!UUID.test(value)) throw new Error("Неверная карусель");
  return { column: "carousel_id", value };
}

function itemOf(entry: Entry) {
  return entry.card_id || (entry.carousel_id ? carouselItemId(entry.carousel_id) : "");
}

/** Readable message when the database has no carousel_id yet. */
function explain(message: string) {
  if (/carousel_id/.test(message)) return "В базе ещё нет места для System Carousels в Плане: запусти supabase/add-plan-carousels.sql в Supabase (SQL Editor)";
  if (/day_key/.test(message)) return "В базе ещё нет пятницы: запусти supabase/add-plan-friday.sql в Supabase (SQL Editor)";
  return message;
}

async function findEntry(supabase: Writer, weekId: string, slot: PlanSlotInput) {
  const { data, error } = await supabase
    .from("plan_entries")
    .select("*")
    .eq("plan_week_id", weekId)
    .eq("day_key", slot.day)
    .eq("role", roleOf(slot.pos))
    .eq("position", slot.pos)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as Entry | null;
}

/** One backup a day. A second one from before can be moved, replaced or removed, but a new one is not added. */
const ONE_BACKUP = "На день теперь один запасной. Обнови страницу";

async function deleteWhere(supabase: Writer, column: "id" | "plan_week_id", value: string, itemId?: string) {
  let query = supabase.from("plan_entries").delete().eq(column, value);
  if (itemId) {
    const item = columnOf(itemId);
    query = query.eq(item.column, item.value);
  }
  const { error } = await query;
  if (error) throw new Error(explain(error.message));
}

async function insertEntry(supabase: Writer, weekId: string, slot: PlanSlotInput, itemId: string) {
  const item = columnOf(itemId);
  const { error } = await supabase
    .from("plan_entries")
    .insert({ plan_week_id: weekId, [item.column]: item.value, day_key: slot.day, role: roleOf(slot.pos), position: slot.pos });
  if (error) throw new Error(explain(error.message));
}

async function run(task: (supabase: Writer) => Promise<void>): Promise<PlanActionResult> {
  const writer = await getWriter();
  if (writer.error) return writer.error;
  try {
    await task(writer.supabase);
    return { ok: true };
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Не получилось сохранить");
  }
}

/** Put a card into a slot, or empty the slot with cardId = null. A card already used in that week moves here. */
export async function setPlanSlotAction(slot: PlanSlotInput, cardId: string | null): Promise<PlanActionResult> {
  if (!validSlot(slot)) return fail("Неверный слот плана");

  return run(async (supabase) => {
    const weekId = await findWeekId(supabase, slot.account, slot.month, slot.week, Boolean(cardId));
    if (!weekId) return;

    const current = await findEntry(supabase, weekId, slot);
    if (!cardId) {
      if (current) await deleteWhere(supabase, "id", current.id);
      return;
    }
    if (current && itemOf(current) === cardId) return;
    if (!current && slot.pos === 2) throw new Error(ONE_BACKUP);

    // One card per week: drop its other usage in this week first.
    await deleteWhere(supabase, "plan_week_id", weekId, cardId);

    if (current) {
      const item = columnOf(cardId);
      // Clear the other column only when it exists (it does once a carousel could be planned).
      const patch: Record<string, string | null> =
        item.column === "carousel_id" ? { carousel_id: item.value, card_id: null } : "carousel_id" in current ? { card_id: item.value, carousel_id: null } : { card_id: item.value };
      const { error } = await supabase.from("plan_entries").update(patch).eq("id", current.id);
      if (error) throw new Error(explain(error.message));
    } else {
      await insertEntry(supabase, weekId, slot, cardId);
    }
  });
}

/** Move the card from one slot to another; the card that was there takes its place (swap). */
export async function movePlanSlotAction(from: PlanSlotInput, to: PlanSlotInput): Promise<PlanActionResult> {
  if (!validSlot(from) || !validSlot(to)) return fail("Неверный слот плана");

  return run(async (supabase) => {
    const fromWeekId = await findWeekId(supabase, from.account, from.month, from.week, false);
    if (!fromWeekId) throw new Error("Слот уже пуст");
    const toWeekId = await findWeekId(supabase, to.account, to.month, to.week, true);
    if (!toWeekId) throw new Error("Не удалось создать неделю");

    const moving = await findEntry(supabase, fromWeekId, from);
    if (!moving) throw new Error("Слот уже пуст");
    const other = await findEntry(supabase, toWeekId, to);
    if (other?.id === moving.id) return;
    if (!other && to.pos === 2) throw new Error(ONE_BACKUP);

    await deleteWhere(supabase, "id", moving.id);
    if (other) await deleteWhere(supabase, "id", other.id);
    const movingItem = itemOf(moving);
    const otherItem = other ? itemOf(other) : null;
    await deleteWhere(supabase, "plan_week_id", toWeekId, movingItem);
    if (otherItem) await deleteWhere(supabase, "plan_week_id", fromWeekId, otherItem);

    try {
      await insertEntry(supabase, toWeekId, to, movingItem);
      if (otherItem) await insertEntry(supabase, fromWeekId, from, otherItem);
    } catch (error) {
      // Put both back where they were so nothing is lost.
      await deleteWhere(supabase, "plan_week_id", toWeekId, movingItem).catch(() => undefined);
      if (otherItem) await deleteWhere(supabase, "plan_week_id", fromWeekId, otherItem).catch(() => undefined);
      await insertEntry(supabase, fromWeekId, from, movingItem).catch(() => undefined);
      if (otherItem) await insertEntry(supabase, toWeekId, to, otherItem).catch(() => undefined);
      throw error;
    }
  });
}

export async function clearPlanWeekAction(input: { account: ProjectKey; month: string; week: PlannedWeek }): Promise<PlanActionResult> {
  if (!validWeekInput(input)) return fail("Неверная неделя");

  return run(async (supabase) => {
    const weekId = await findWeekId(supabase, input.account, input.month, input.week, false);
    if (weekId) await deleteWhere(supabase, "plan_week_id", weekId);
  });
}
