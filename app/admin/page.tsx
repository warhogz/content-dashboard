import { redirect } from "next/navigation";
import { ReelsPage } from "@/components/reels/reels-page";
import { getAdminData } from "@/lib/supabase/data";
import { hasSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const data = await getAdminData();
  if (!data) redirect("/login");
  return <ReelsPage cards={data.cards} statuses={data.statuses} types={data.types} catalogs={data.catalogs} editable preview={!hasSupabase()} />;
}
