import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { PlanWeek } from "@/components/plan/plan-week";
import { ACCOUNT_COOKIE } from "@/lib/account";
import { weekPrefix } from "@/lib/plan/board";
import { isValidMonthKey, planWeekOfDate, weekRangeRu } from "@/lib/plan/dates";
import { accountFromParam } from "@/lib/sections";
import { getPlanSnapshot } from "@/lib/supabase/planner-data";
import { todayIso } from "@/lib/time";
import { serverTimeZone } from "@/lib/time.server";
import type { ProjectKey } from "@/lib/types";

// One week of the plan to send to someone: /plan/2026-12-14?account=la (any day of that week works).
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ week: string }>; searchParams: Promise<{ account?: string | string[] }> };

async function read({ params, searchParams }: Props) {
  const [{ week: day }, { account: param }, jar] = await Promise.all([params, searchParams, cookies()]);
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(day) && isValidMonthKey(day.slice(0, 7)) ? new Date(`${day}T00:00:00Z`) : null;
  if (!parsed || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== day) notFound();
  const account: ProjectKey = accountFromParam(Array.isArray(param) ? param[0] : param) ?? (jar.get(ACCOUNT_COOKIE)?.value === "mena" ? "mena" : "main");
  return { account, ...planWeekOfDate(day) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { account, month, week } = await read(props);
  return { title: `План ${account === "mena" ? "Mena" : "LA"} · ${weekRangeRu(month, week)} · NOBÉL` };
}

export default async function PlanWeekPage(props: Props) {
  await serverTimeZone();
  const [{ account, month, week }, plan] = await Promise.all([read(props), getPlanSnapshot({ withLibrary: false })]);

  // Only this week leaves the server.
  const prefix = weekPrefix(account, month, week);
  const slots = Object.fromEntries(Object.entries(plan.slots).filter(([key]) => key.startsWith(prefix)));
  const cards = Object.fromEntries(Object.values(slots).map((id) => [id, plan.cards[id]]));

  return <PlanWeek account={account} month={month} week={week} slots={slots} cards={cards} serverToday={todayIso()} />;
}
