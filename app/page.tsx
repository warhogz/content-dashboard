import { ReelsPage } from "@/components/reels/reels-page";
import { getDashboardData } from "@/lib/supabase/data";
import { hasSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { statuses, types, cards } = await getDashboardData();
  return <ReelsPage cards={cards} statuses={statuses} types={types} editable={false} preview={!hasSupabase()} />;
}
