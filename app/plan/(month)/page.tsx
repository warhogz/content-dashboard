import { AdminPlan } from "@/components/plan/admin-plan";
import { isValidMonthKey } from "@/lib/plan/dates";
import { todayIso } from "@/lib/time";
import { serverTimeZone } from "@/lib/time.server";
import { getPlanSnapshot } from "@/lib/supabase/planner-data";

// The plan can be edited without signing in (the owner's choice): same editor as /admin/plan,
// only the lists of projects and rooms stay in the admin.
export const dynamic = "force-dynamic";

export default async function PlanRoutePage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  await serverTimeZone();
  const [{ month }, snapshot] = await Promise.all([searchParams, getPlanSnapshot({ withLibrary: true })]);

  return <AdminPlan snapshot={snapshot} catalogs={null} serverToday={todayIso()} initialMonth={isValidMonthKey(month) ? month : null} />;
}
