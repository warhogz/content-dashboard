import { CarouselsPrint } from "@/components/carousels/carousels-print";
import { getCarouselsData } from "@/lib/supabase/carousel-data";

export const dynamic = "force-dynamic";

export const metadata = { title: "Подборка каруселей · NOBÉL" };

export default async function CarouselsPrintPage({ searchParams }: { searchParams: Promise<{ ids?: string; account?: string }> }) {
  // Same rule as the public page: hidden carousels are not shown.
  const [{ ids = "", account }, data] = await Promise.all([searchParams, getCarouselsData({ includeHidden: false })]);
  const wanted = ids
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean)
    .slice(0, 200);
  const byId = new Map(data.carousels.map((carousel) => [carousel.id, carousel]));
  const picked = wanted.map((id) => byId.get(id)).filter((carousel): carousel is NonNullable<typeof carousel> => Boolean(carousel));

  return <CarouselsPrint carousels={picked} statuses={data.statuses} account={account === "mena" ? "mena" : "main"} />;
}
