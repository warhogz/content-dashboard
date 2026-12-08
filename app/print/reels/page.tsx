import { ReelsPrint } from "@/components/reels/reels-print";
import { getDashboardData } from "@/lib/supabase/data";

export const dynamic = "force-dynamic";

export const metadata = { title: "Подборка рилс · NOBÉL" };

export default async function ReelsPrintPage({ searchParams }: { searchParams: Promise<{ ids?: string; account?: string }> }) {
  const [{ ids = "", account }, { statuses, types, cards }] = await Promise.all([searchParams, getDashboardData()]);
  const wanted = ids.split(",").map((id) => id.trim()).filter(Boolean).slice(0, 200);
  const byId = new Map(cards.map((card) => [card.id, card]));
  // Same rule as the public page: hidden reels are not shown.
  const picked = wanted.map((id) => byId.get(id)).filter((card): card is NonNullable<typeof card> => Boolean(card && !card.is_hidden));

  return <ReelsPrint cards={picked} statuses={statuses} types={types} account={account === "mena" ? "mena" : "main"} />;
}
