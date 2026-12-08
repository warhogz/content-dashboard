"use client";

import { MediaDashboard } from "@/components/media-dashboard";
import { MediaOutletRow } from "@/lib/types";

// Edit mode of the press page: same layout, plus add / change / delete.
export function AdminMediaWorkspace({ initialData }: { initialData: { outlets: MediaOutletRow[] } }) {
  return <MediaDashboard outlets={initialData.outlets} editable />;
}
