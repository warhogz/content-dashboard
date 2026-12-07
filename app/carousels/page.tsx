import { CarouselsDashboard } from "@/components/carousels/carousels-dashboard";
import { getCarouselsData } from "@/lib/supabase/carousel-data";

export const dynamic = "force-dynamic";

export default async function CarouselsPage() {
  const data = await getCarouselsData({ includeHidden: false });
  return <CarouselsDashboard data={data} editable={false} />;
}
