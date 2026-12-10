"use server";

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
const DAYS: PlannedDay[] = ["monday", "tuesday", "wednesday", "thursday"];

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

async function findEntry(supabase: Writer, weekId: string, slot: PlanSlotInput) {
  const { data, error } = await supabase
    .from("plan_entries")
    .select("id, card_id")
    .eq("plan_week_id", weekId)
    .eq("day_key", slot.day)
    .eq("role", roleOf(slot.pos))
    .eq("position", slot.pos)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as { id: string; card_id: string } | null;
}

async function deleteWhere(supabase: Writer, column: "id" | "plan_week_id", value: string, cardId?: string) {
  let query = supabase.from("plan_entries").delete().eq(column, value);
  if (cardId) query = query.eq("card_id", cardId);
  const { error } = await query;
  if (error) throw new Error(error.message);
}

async function insertEntry(supabase: Writer, weekId: string, slot: PlanSlotInput, cardId: string) {
  const { error } = await supabase
    .from("plan_entries")
    .insert({ plan_week_id: weekId, card_id: cardId, day_key: slot.day, role: roleOf(slot.pos), position: slot.pos });
  if (error) throw new Error(error.message);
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
    if (current?.card_id === cardId) return;

    // One card per week: drop its other usage in this week first.
    await deleteWhere(supabase, "plan_week_id", weekId, cardId);

    if (current) {
      const { error } = await supabase.from("plan_entries").update({ card_id: cardId }).eq("id", current.id);
      if (error) throw new Error(error.message);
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

    await deleteWhere(supabase, "id", moving.id);
    if (other) await deleteWhere(supabase, "id", other.id);
    await deleteWhere(supabase, "plan_week_id", toWeekId, moving.card_id);
    if (other) await deleteWhere(supabase, "plan_week_id", fromWeekId, other.card_id);

    try {
      await insertEntry(supabase, toWeekId, to, moving.card_id);
      if (other) await insertEntry(supabase, fromWeekId, from, other.card_id);
    } catch (error) {
      // Put both cards back where they were so nothing is lost.
      await supabase.from("plan_entries").delete().eq("plan_week_id", toWeekId).eq("card_id", moving.card_id);
      if (other) await supabase.from("plan_entries").delete().eq("plan_week_id", fromWeekId).eq("card_id", other.card_id);
      await insertEntry(supabase, fromWeekId, from, moving.card_id).catch(() => undefined);
      if (other) await insertEntry(supabase, toWeekId, to, other.card_id).catch(() => undefined);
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
