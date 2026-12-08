"use client";

import { BloggersDashboard } from "@/components/bloggers-dashboard";
import { BloggerRow } from "@/lib/types";

// Edit mode of the bloggers page: same layout, plus add / change / delete.
export function AdminBloggersWorkspace({ initialData }: { initialData: { bloggers: BloggerRow[] } }) {
  return <BloggersDashboard bloggers={initialData.bloggers} editable />;
}
