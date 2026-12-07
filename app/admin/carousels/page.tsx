import { redirect } from "next/navigation";
import { CarouselsDashboard } from "@/components/carousels/carousels-dashboard";
import { getCarouselsData } from "@/lib/supabase/carousel-data";

export const dynamic = "force-dynamic";

export default async function AdminCarouselsPage() {
  const data = await getCarouselsData({ includeHidden: true });
  // The middleware already sends guests to /login; this is a second check for the editing page.
  if (!data.isPreview && !data.isSignedIn) redirect("/login");

  return <CarouselsDashboard data={data} editable />;
}
