import type { Metadata } from "next";
import AdminPage from "../page";
import { REEL_SECTION_TITLE } from "@/lib/sections";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: `${REEL_SECTION_TITLE.trash} · правка · NOBÉL` };

export default AdminPage;
