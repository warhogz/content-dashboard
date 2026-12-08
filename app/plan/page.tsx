import { PublicPlan } from "@/components/plan/public-plan";
import { isValidMonthKey } from "@/lib/plan/dates";
import { todayIso } from "@/lib/time";
import { serverTimeZone } from "@/lib/time.server";
import { getPlanSnapshot } from "@/lib/supabase/planner-data";

export default async function PlanRoutePage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  await serverTimeZone();
  const [{ month }, plan] = await Promise.all([searchParams, getPlanSnapshot({ withLibrary: false })]);

  return <PublicPlan slots={plan.slots} cards={plan.cards} serverToday={todayIso()} initialMonth={isValidMonthKey(month) ? month : null} />;
}
