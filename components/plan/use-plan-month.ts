"use client";

import { useCallback, useEffect, useState } from "react";
import { isValidMonthKey, planWeekOfDate, toIsoDate } from "@/lib/plan/dates";

/**
 * Today's plan week. Starts from the server's date (so the first render matches) and switches
 * to the phone's own date after mount — the server may live in another time zone.
 */
export function useToday(serverToday: string) {
  const [today, setToday] = useState(serverToday);
  useEffect(() => setToday(toIsoDate(new Date())), []);
  return { today, current: planWeekOfDate(today) };
}

/** Selected month, kept in ?month=2026-12 so a link opens the same month. */
export function useMonthParam(initial: string) {
  const [month, setMonthState] = useState(initial);

  const setMonth = useCallback((next: string) => {
    if (!isValidMonthKey(next)) return;
    setMonthState(next);
    const url = new URL(window.location.href);
    url.searchParams.set("month", next);
    window.history.replaceState(window.history.state, "", url);
  }, []);

  return [month, setMonth] as const;
}

/** Scroll the current week into view once (when it is not already the first one). */
export function useScrollToWeek(id: string | null) {
  useEffect(() => {
    if (!id) return;
    const element = document.getElementById(id);
    if (element && element.getBoundingClientRect().top > window.innerHeight * 0.6) {
      element.scrollIntoView({ block: "start" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
