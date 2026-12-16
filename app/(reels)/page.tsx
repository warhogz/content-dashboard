import type { Metadata } from "next";
import { ReelsPage } from "@/components/reels/reels-page";
import { getShelvedCarousels } from "@/lib/supabase/carousel-data";
import { getDashboardData } from "@/lib/supabase/data";
import { getPlanSnapshot } from "@/lib/supabase/planner-data";
import { hasSupabase } from "@/lib/supabase/server";
import { REEL_SECTION_TITLE, reelSectionOf } from "@/lib/sections";

export const dynamic = "force-dynamic";

/** /trial and the others come here as ?section= (see rewrites in next.config.ts); the page itself reads the address. */
export async function generateMetadata({ searchParams }: { searchParams: Promise<{ section?: string }> }): Promise<Metadata> {
  const section = reelSectionOf(`/${(await searchParams).section}`);
  return section ? { title: `${REEL_SECTION_TITLE[section]} · NOBÉL` } : {};
}

export default async function HomePage() {
  const [{ statuses, types, cards }, plan, shelved] = await Promise.all([getDashboardData(), getPlanSnapshot({ withLibrary: false }), getShelvedCarousels({ includeHidden: false })]);
  return <ReelsPage cards={cards} statuses={statuses} types={types} shelvedCarousels={shelved} plan={{ slots: plan.slots, cards: plan.cards }} editable={false} preview={!hasSupabase()} />;
}
