"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { isValidMonthKey, planWeekOfDate, planWeekPlace, toIsoDate } from "@/lib/plan/dates";
import { ACCOUNT_PARAM, accountToParam, publicPath } from "@/lib/sections";
import type { ProjectKey } from "@/lib/types";

/**
 * Today's plan week. Starts from the server's date (so the first render matches) and switches
 * to the phone's own date after mount — the server may live in another time zone.
 */
export function useToday(serverToday: string) {
  const [today, setToday] = useState(serverToday);
  useEffect(() => setToday(toIsoDate(new Date())), []);
  return { today, current: planWeekOfDate(today) };
}

/**
 * What the plan shows, read from the address: a month (/plan?month=2026-12) or one week (/plan/2026-12-14).
 * Moving around only changes the address, so it is instant and any view can be sent as a link.
 */
export function usePlanPlace(account: ProjectKey, currentMonth: string) {
  const pathname = usePathname() || "/plan";
  const monthParam = useSearchParams().get("month");
  const base = pathname.startsWith("/admin") ? "/admin/plan" : "/plan";
  const place = planWeekPlace(publicPath(pathname).split("/")[2]);
  const month = place?.month ?? (isValidMonthKey(monthParam) ? monthParam : currentMonth);

  const go = (path: string, step: boolean) => {
    const url = `${path}${path.includes("?") ? "&" : "?"}${ACCOUNT_PARAM}=${accountToParam(account)}`;
    // «Месяц» ↔ «Неделя» is a step the Back button undoes; leafing through months or weeks is not.
    if (step) window.history.pushState(null, "", url);
    else window.history.replaceState(null, "", url);
  };

  return {
    month,
    /** The only week on screen, or null in the month view. */
    week: place?.week ?? null,
    monday: place?.monday ?? null,
    openMonth: (key: string) => go(`${base}?month=${key}`, Boolean(place)),
    openWeek: (monday: string) => go(`${base}/${monday}`, !place)
  };
}
