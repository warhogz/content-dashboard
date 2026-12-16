import { redirect } from "next/navigation";
import { ReelsPage } from "@/components/reels/reels-page";
import { getShelvedCarousels } from "@/lib/supabase/carousel-data";
import { getAdminData } from "@/lib/supabase/data";
import { getPlanSnapshot } from "@/lib/supabase/planner-data";
import { hasSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const [data, plan, shelved] = await Promise.all([getAdminData(), getPlanSnapshot({ withLibrary: false }), getShelvedCarousels({ includeHidden: true })]);
  if (!data) redirect("/login");
  return (
    <ReelsPage
      cards={data.cards}
      statuses={data.statuses}
      types={data.types}
      shelvedCarousels={shelved}
      catalogs={data.catalogs}
      plan={{ slots: plan.slots, cards: plan.cards }}
      editable
      preview={!hasSupabase()}
    />
  );
}
