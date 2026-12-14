import { todayIso } from "@/lib/time";
import { PlannedDay, PlannedWeek } from "@/lib/types";

const monthMap: Record<string, number> = {
  january: 0,
  february: 1,
  march: 2,
  april: 3,
  may: 4,
  june: 5,
  july: 6,
  august: 7,
  september: 8,
  october: 9,
  november: 10,
  december: 11
};

export const plannerWeekOrder: PlannedWeek[] = ["week_1", "week_2", "week_3", "week_4", "week_5"];
export const plannerDayOrder: PlannedDay[] = ["monday", "tuesday", "wednesday", "thursday", "friday"];

export function parseMonthLabelToDate(monthLabel: string | null | undefined) {
  if (!monthLabel) return null;

  const [monthName, yearText] = monthLabel.trim().split(/\s+/);
  const monthIndex = monthMap[monthName?.toLowerCase() || ""];
  const year = Number(yearText);

  if (monthIndex == null || !Number.isFinite(year)) return null;
  return new Date(year, monthIndex, 1);
}

export function monthLabelToSortDate(monthLabel: string | null | undefined) {
  const date = parseMonthLabelToDate(monthLabel);
  if (!date) return null;

  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

const weekIndex: Record<PlannedWeek, number> = {
  week_1: 0,
  week_2: 1,
  week_3: 2,
  week_4: 3,
  week_5: 4
};

// Week N of a month starts on the N-th Monday of that month, so every
// Monday–Friday slot maps to a real calendar day and no two months overlap.
// Thursday or Friday of the last week may spill into the next month (e.g. Mon 29 → Fri 2).
export function planWeekMonday(monthLabel: string | null | undefined, weekKey: PlannedWeek) {
  const monthStart = parseMonthLabelToDate(monthLabel);
  if (!monthStart) return null;

  const firstMondayOffset = (8 - monthStart.getDay()) % 7;
  return new Date(monthStart.getFullYear(), monthStart.getMonth(), 1 + firstMondayOffset + weekIndex[weekKey] * 7);
}

// Week 5 only exists in months that have five Mondays.
export function isPlanWeekInMonth(monthLabel: string | null | undefined, weekKey: PlannedWeek) {
  const monthStart = parseMonthLabelToDate(monthLabel);
  const monday = planWeekMonday(monthLabel, weekKey);
  if (!monthStart || !monday) return true;
  return monday.getMonth() === monthStart.getMonth();
}

export function plannedDayDate(monthLabel: string, weekKey: PlannedWeek, dayKey: PlannedDay) {
  const monday = planWeekMonday(monthLabel, weekKey);
  if (!monday) return null;

  return new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + plannerDayOrder.indexOf(dayKey));
}

export function plannedDayIso(monthLabel: string, weekKey: PlannedWeek, dayKey: PlannedDay) {
  const date = plannedDayDate(monthLabel, weekKey, dayKey);
  if (!date) return null;

  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function formatPlannedDateRuShort(value: string | null | undefined) {
  if (!value) return null;

  const [yearText, monthText, dayText] = value.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);

  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return value;
  }

  return new Date(year, month - 1, day).toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "short"
  });
}

function localTodayIso() {
  return todayIso();
}

export function isPlannedDateActive(value: string | null | undefined) {
  if (!value) return false;
  return value >= localTodayIso();
}

/* ---------- Month keys ("2026-12") and Russian labels for the plan UI ---------- */

const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTHS_RU = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
const MONTHS_RU_GEN = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const MONTHS_RU_SHORT = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];

export const DAY_RU: Record<PlannedDay, { short: string; long: string }> = {
  monday: { short: "Пн", long: "Понедельник" },
  tuesday: { short: "Вт", long: "Вторник" },
  wednesday: { short: "Ср", long: "Среда" },
  thursday: { short: "Чт", long: "Четверг" },
  friday: { short: "Пт", long: "Пятница" }
};

function pad(value: number) {
  return `${value}`.padStart(2, "0");
}

export function toIsoDate(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function isValidMonthKey(value: string | null | undefined): value is string {
  return Boolean(value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value));
}

export function monthKeyOf(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

/** "2026-12-01" (plan_weeks.month_sort_date) → "2026-12" */
export function monthKeyFromSortDate(value: string) {
  return value.slice(0, 7);
}

/** "2026-12" → "December 2026", the label format stored in plan_weeks.month_label. */
export function monthKeyToLabel(key: string) {
  const [year, month] = key.split("-").map(Number);
  return `${MONTHS_EN[month - 1]} ${year}`;
}

export function shiftMonthKey(key: string, delta: number) {
  const [year, month] = key.split("-").map(Number);
  return monthKeyOf(new Date(year, month - 1 + delta, 1));
}

/** "2026-12" → "Декабрь 2026" */
export function monthTitleRu(key: string) {
  const [year, month] = key.split("-").map(Number);
  return `${MONTHS_RU[month - 1]} ${year}`;
}

export function monthNameRu(key: string) {
  return MONTHS_RU[Number(key.split("-")[1]) - 1];
}

export function planDate(monthKey: string, week: PlannedWeek, day: PlannedDay) {
  return plannedDayDate(monthKeyToLabel(monthKey), week, day);
}

/** Weeks that exist in a month: four, or five when the month has five Mondays. */
export function monthWeeks(monthKey: string) {
  const label = monthKeyToLabel(monthKey);
  return plannerWeekOrder.filter((week) => isPlanWeekInMonth(label, week));
}

/** "8 дек" */
export function shortDateRu(date: Date) {
  return `${date.getDate()} ${MONTHS_RU_SHORT[date.getMonth()]}`;
}

/** "9 декабря" */
export function longDateRu(date: Date) {
  return `${date.getDate()} ${MONTHS_RU_GEN[date.getMonth()]}`;
}

/** "8–11 дек" or "29 дек – 1 янв" */
export function weekRangeRu(monthKey: string, week: PlannedWeek) {
  const start = planDate(monthKey, week, "monday");
  const end = planDate(monthKey, week, plannerDayOrder[plannerDayOrder.length - 1]);
  if (!start || !end) return "";
  if (start.getMonth() === end.getMonth()) return `${start.getDate()}–${shortDateRu(end)}`;
  return `${shortDateRu(start)} – ${shortDateRu(end)}`;
}

/** The plan week (month + week_N) that contains the given day: week N starts on the N-th Monday of the month. */
export function planWeekOfDate(isoDate: string): { month: string; week: PlannedWeek } {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  const monday = new Date(year, month - 1, day - ((date.getDay() + 6) % 7));
  const index = Math.floor((monday.getDate() - 1) / 7);
  return { month: monthKeyOf(monday), week: plannerWeekOrder[Math.min(index, 4)] };
}

export type PlanWeekPlace = { month: string; week: PlannedWeek; monday: string };

/** "2026-12-16" → its plan week, or null when it is not a real day. */
export function planWeekPlace(isoDay: string | null | undefined): PlanWeekPlace | null {
  if (!isoDay || !/^\d{4}-\d{2}-\d{2}$/.test(isoDay)) return null;
  const [year, month, day] = isoDay.split("-").map(Number);
  if (toIsoDate(new Date(year, month - 1, day)) !== isoDay) return null;
  const place = planWeekOfDate(isoDay);
  return { ...place, monday: toIsoDate(planDate(place.month, place.week, "monday")!) };
}

/** The Monday `delta` weeks away. */
export function shiftMonday(monday: string, delta: number) {
  const [year, month, day] = monday.split("-").map(Number);
  return toIsoDate(new Date(year, month - 1, day + delta * 7));
}
