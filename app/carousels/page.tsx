import { CarouselsDashboard } from "@/components/carousels/carousels-dashboard";
import { getCarouselsData } from "@/lib/supabase/carousel-data";
import { getDashboardData } from "@/lib/supabase/data";
import { hasSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function CarouselsPage() {
  const [data, feed] = await Promise.all([getCarouselsData({ includeHidden: false }), getDashboardData()]);
  return (
    <CarouselsDashboard
      data={data}
      editable={false}
      feed={{ cards: feed.cards, statuses: feed.statuses, types: feed.types, preview: !hasSupabase() }}
    />
  );
}
