import { MediaDashboard } from "@/components/media-dashboard";
import { getMediaOutletsData } from "@/lib/supabase/data";

export default async function PressPage() {
  const { outlets } = await getMediaOutletsData();
  return <MediaDashboard outlets={outlets} />;
}
