import { BloggersDashboard } from "@/components/bloggers-dashboard";
import { getBloggersData } from "@/lib/supabase/data";

export default async function BloggersPage() {
  const { bloggers } = await getBloggersData();
  return <BloggersDashboard bloggers={bloggers} />;
}
