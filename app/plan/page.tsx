import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminPlan } from "@/components/plan/admin-plan";
import { planWeekPlace, weekRangeRu } from "@/lib/plan/dates";
import { accountFromParam } from "@/lib/sections";
import { todayIso } from "@/lib/time";
import { serverTimeZone } from "@/lib/time.server";
import { getPlanSnapshot } from "@/lib/supabase/planner-data";

// The plan can be edited without signing in (the owner's choice): same editor as /admin/plan,
// only the lists of projects and rooms stay in the admin.
export const dynamic = "force-dynamic";

/** /plan/2026-12-14 comes here as ?week=2026-12-14 (see rewrites in next.config.ts); the page itself reads the address. */
type Props = { searchParams: Promise<{ week?: string; account?: string }> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { week, account } = await searchParams;
  const place = planWeekPlace(week);
  const key = accountFromParam(account);
  const name = key ? (key === "mena" ? " Mena" : " LA") : "";
  return { title: `План${name}${place ? ` · ${weekRangeRu(place.month, place.week)}` : ""} · NOBÉL` };
}

export default async function PlanRoutePage({ searchParams }: Props) {
  await serverTimeZone();
  const [{ week }, snapshot] = await Promise.all([searchParams, getPlanSnapshot({ withLibrary: true })]);
  if (week && !planWeekPlace(week)) notFound();

  return <AdminPlan snapshot={snapshot} catalogs={null} serverToday={todayIso()} />;
}
