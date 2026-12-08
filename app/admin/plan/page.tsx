import { AdminPlan } from "@/components/plan/admin-plan";
import { isValidMonthKey, toIsoDate } from "@/lib/plan/dates";
import { getPlanMetadataCatalogs } from "@/lib/supabase/plan-catalogs";
import { getPlanSnapshot } from "@/lib/supabase/planner-data";

export default async function AdminPlanPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const [{ month }, snapshot, catalogs] = await Promise.all([searchParams, getPlanSnapshot({ withLibrary: true }), getPlanMetadataCatalogs()]);

  return <AdminPlan snapshot={snapshot} catalogs={catalogs} serverToday={toIsoDate(new Date())} initialMonth={isValidMonthKey(month) ? month : null} />;
}
