import { redirect } from "next/navigation";
import { ReelsPage } from "@/components/reels/reels-page";
import { getAdminData } from "@/lib/supabase/data";
import { getPlanSnapshot } from "@/lib/supabase/planner-data";
import { hasSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const [data, plan] = await Promise.all([getAdminData(), getPlanSnapshot({ withLibrary: false })]);
  if (!data) redirect("/login");
  return (
    <ReelsPage
      cards={data.cards}
      statuses={data.statuses}
      types={data.types}
      catalogs={data.catalogs}
      plan={{ slots: plan.slots, cards: plan.cards }}
      editable
      preview={!hasSupabase()}
    />
  );
}
