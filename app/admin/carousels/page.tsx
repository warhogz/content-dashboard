import { redirect } from "next/navigation";
import { CarouselsDashboard } from "@/components/carousels/carousels-dashboard";
import { getCarouselsData } from "@/lib/supabase/carousel-data";
import { getAdminData } from "@/lib/supabase/data";
import { getPlanSnapshot } from "@/lib/supabase/planner-data";
import { hasSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AdminCarouselsPage() {
  const [data, feed, plan] = await Promise.all([getCarouselsData({ includeHidden: true }), getAdminData(), getPlanSnapshot({ withLibrary: false })]);
  // The middleware already sends guests to /login; this is a second check for the editing page.
  if (!data.isPreview && !data.isSignedIn) redirect("/login");

  return (
    <CarouselsDashboard
      data={data}
      editable
      planSlots={plan.slots}
      feed={feed ? { cards: feed.cards, statuses: feed.statuses, types: feed.types, catalogs: feed.catalogs, preview: !hasSupabase() } : undefined}
    />
  );
}
