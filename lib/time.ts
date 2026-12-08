// One place that decides "what day is it" and how a moment reads as a calendar date.
//
// The server (Vercel) runs in UTC, phones run in their own time zone. If both used
// plain Date getters, "сегодня", "4 дек" and week boundaries could differ by a day in
// the evening or after midnight. So every calendar date is read in ONE time zone:
// the visitor's own, which the browser saves in a cookie so the server can use it too.

export const TZ_COOKIE = "nobel_tz";

// Used only until the browser has told us its zone (first visit).
export const DEFAULT_TIME_ZONE = process.env.NEXT_PUBLIC_TIME_ZONE || "America/New_York";

export function validTimeZone(value: string | null | undefined): value is string {
  if (!value) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

let current = DEFAULT_TIME_ZONE;

/** Set by <TimeZoneSync> before the page renders (on the server and in the browser). */
export function setAppTimeZone(zone: string | null | undefined) {
  if (validTimeZone(zone)) current = zone;
}

export function appTimeZone() {
  return current;
}

export function deviceTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || DEFAULT_TIME_ZONE;
  } catch {
    return DEFAULT_TIME_ZONE;
  }
}

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(zone: string) {
  let value = formatters.get(zone);
  if (!value) {
    value = new Intl.DateTimeFormat("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric", weekday: "short", hourCycle: "h23" });
    formatters.set(zone, value);
  }
  return value;
}

const WEEKDAY_INDEX: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export type CalendarDay = {
  year: number;
  /** 0–11, like Date#getMonth */
  month: number;
  day: number;
  /** 0 = Sunday, like Date#getDay */
  weekday: number;
  /** YYYY-MM-DD */
  iso: string;
};

/** The calendar day a moment falls on, in the app's time zone. */
export function calendarDay(value: Date | number | string = Date.now(), zone = current): CalendarDay | null {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const parts: Record<string, string> = {};
  for (const part of formatter(zone).formatToParts(date)) parts[part.type] = part.value;
  const year = Number(parts.year);
  const month = Number(parts.month) - 1;
  const day = Number(parts.day);
  return {
    year,
    month,
    day,
    weekday: WEEKDAY_INDEX[parts.weekday] ?? 0,
    iso: `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`
  };
}

/** A local Date at midnight of today's calendar day in the app's zone (for day arithmetic). */
export function todayDate(now: Date | number = Date.now()) {
  const today = calendarDay(now) ?? calendarDay(Date.now(), "UTC")!;
  return new Date(today.year, today.month, today.day);
}

export function todayIso(now: Date | number = Date.now()) {
  return calendarDay(now)?.iso ?? new Date().toISOString().slice(0, 10);
}
