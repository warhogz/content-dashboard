import { PublicPlan } from "@/components/plan/public-plan";
import { isValidMonthKey, toIsoDate } from "@/lib/plan/dates";
import { getPlanSnapshot } from "@/lib/supabase/planner-data";

export default async function PlanRoutePage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const [{ month }, plan] = await Promise.all([searchParams, getPlanSnapshot({ withLibrary: false })]);

  return <PublicPlan slots={plan.slots} cards={plan.cards} serverToday={toIsoDate(new Date())} initialMonth={isValidMonthKey(month) ? month : null} />;
}
