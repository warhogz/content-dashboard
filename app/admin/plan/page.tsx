import { notFound } from "next/navigation";
import { AdminPlan } from "@/components/plan/admin-plan";
import { planWeekPlace } from "@/lib/plan/dates";
import { todayIso } from "@/lib/time";
import { serverTimeZone } from "@/lib/time.server";
import { getPlanMetadataCatalogs } from "@/lib/supabase/plan-catalogs";
import { getPlanSnapshot } from "@/lib/supabase/planner-data";

export default async function AdminPlanPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  await serverTimeZone();
  const [{ week }, snapshot, catalogs] = await Promise.all([searchParams, getPlanSnapshot({ withLibrary: true }), getPlanMetadataCatalogs()]);
  if (week && !planWeekPlace(week)) notFound();

  return <AdminPlan snapshot={snapshot} catalogs={catalogs} serverToday={todayIso()} />;
}
