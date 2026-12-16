import { NextRequest } from "next/server";
import { webLink, isDropbox } from "@/lib/plan/pdf";
import { cleanRefUrl, formatLabel } from "@/lib/reels";
import type { SelectionButton, SelectionItem } from "@/lib/selection-pdf";
import { idsFrom, selectionPdfResponse, todayLabel } from "@/lib/selection-pdf.server";
import { getDashboardData } from "@/lib/supabase/data";
import { serverTimeZone } from "@/lib/time.server";

// Picked reels as a PDF (see lib/selection-pdf.tsx). Open to everyone, like the Reels page.
// ?account=main|mena&ids=a,b,c — in the order picked.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams;
  const mena = query.get("account") === "mena";
  const ids = idsFrom(query.get("ids"));
  if (!ids.length) return new Response("Не выбраны ролики", { status: 400 });

  try {
    await serverTimeZone();
    const { cards, types } = await getDashboardData();
    const byId = new Map(cards.map((card) => [card.id, card]));
    const typeById = new Map(types.map((type) => [type.id, type]));
    // Same rule as the public page: hidden reels are not shown.
    const picked = ids.map((id) => byId.get(id)).filter((card): card is NonNullable<typeof card> => Boolean(card && !card.is_hidden));

    const items: SelectionItem[] = picked.map((card) => {
      const link = webLink(card.link);
      const ref = webLink(card.ref_url ? cleanRefUrl(card.ref_url) : null);
      const buttons: SelectionButton[] = [];
      if (link) buttons.push({ label: isDropbox(link) ? "Открыть в Dropbox" : "Открыть ссылку", url: link, tone: "dropbox" });
      if (ref) buttons.push({ label: "REF", url: ref, tone: "dark" });
      return {
        id: card.id,
        title: card.title,
        kind: formatLabel(typeById.get(card.type_id) ?? card.type) || "Рилс",
        meta: [card.project_name, card.room_zone].filter(Boolean).join(" · "),
        cover: card.thumbnail_url,
        buttons
      };
    });

    return await selectionPdfResponse({ heading: "Рилс", accountLabel: mena ? "Mena" : "LA", dateLabel: todayLabel(), noun: ["ролик", "ролика", "роликов"], items }, "nobel-reels.pdf");
  } catch (error) {
    console.error("Reels PDF failed", error);
    return new Response("Не получилось собрать PDF", { status: 500 });
  }
}
