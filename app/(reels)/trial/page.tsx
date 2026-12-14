import type { Metadata } from "next";
import HomePage from "../page";
import { REEL_SECTION_TITLE } from "@/lib/sections";

// The same page as "/": which tile is open is read from the address (see lib/sections.ts).
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: `${REEL_SECTION_TITLE.trial} · NOBÉL` };

export default HomePage;
