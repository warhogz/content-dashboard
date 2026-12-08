import { ReelsPage } from "@/components/reels/reels-page";
import { getDashboardData } from "@/lib/supabase/data";
import { getPlanSnapshot } from "@/lib/supabase/planner-data";
import { hasSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [{ statuses, types, cards }, plan] = await Promise.all([getDashboardData(), getPlanSnapshot({ withLibrary: false })]);
  return <ReelsPage cards={cards} statuses={statuses} types={types} plan={{ slots: plan.slots, cards: plan.cards }} editable={false} preview={!hasSupabase()} />;
}
