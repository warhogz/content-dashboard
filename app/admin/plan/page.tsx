import { AdminPlan } from "@/components/plan/admin-plan";
import { isValidMonthKey } from "@/lib/plan/dates";
import { todayIso } from "@/lib/time";
import { serverTimeZone } from "@/lib/time.server";
import { getPlanMetadataCatalogs } from "@/lib/supabase/plan-catalogs";
import { getPlanSnapshot } from "@/lib/supabase/planner-data";

export default async function AdminPlanPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  await serverTimeZone();
  const [{ month }, snapshot, catalogs] = await Promise.all([searchParams, getPlanSnapshot({ withLibrary: true }), getPlanMetadataCatalogs()]);

  return <AdminPlan snapshot={snapshot} catalogs={catalogs} serverToday={todayIso()} initialMonth={isValidMonthKey(month) ? month : null} />;
}
