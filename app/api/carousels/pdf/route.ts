import { NextRequest } from "next/server";
import { webLink, isDropbox } from "@/lib/plan/pdf";
import { formatCarouselNumber, slidesLabel } from "@/lib/carousels";
import type { SelectionButton, SelectionItem } from "@/lib/selection-pdf";
import { idsFrom, selectionPdfResponse, todayLabel } from "@/lib/selection-pdf.server";
import { getCarouselsData } from "@/lib/supabase/carousel-data";
import { serverTimeZone } from "@/lib/time.server";

// Picked System Carousels as a PDF (see lib/selection-pdf.tsx). Open to everyone, like the Carousels page.
// ?account=main|mena&ids=a,b,c — in the order picked. No Figma links: the file is for those who publish.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams;
  const mena = query.get("account") === "mena";
  const ids = idsFrom(query.get("ids"));
  if (!ids.length) return new Response("Не выбраны карусели", { status: 400 });

  try {
    await serverTimeZone();
    // Same rule as the public page: hidden carousels are not shown.
    const data = await getCarouselsData({ includeHidden: false });
    const byId = new Map(data.carousels.map((carousel) => [carousel.id, carousel]));
    const picked = ids.map((id) => byId.get(id)).filter((carousel): carousel is NonNullable<typeof carousel> => Boolean(carousel));

    const items: SelectionItem[] = picked.map((carousel) => {
      const dropbox = webLink(carousel.dropbox_url);
      const texts = webLink(carousel.texts_url);
      const instagram = webLink(carousel.instagram_url);
      const buttons: SelectionButton[] = [];
      if (dropbox) buttons.push({ label: isDropbox(dropbox) ? "Открыть в Dropbox" : "Открыть папку", url: dropbox, tone: "dropbox" });
      if (texts) buttons.push({ label: "Тексты", url: texts, tone: "light" });
      if (instagram) buttons.push({ label: "Instagram", url: instagram, tone: "dark" });
      return {
        id: carousel.id,
        title: carousel.title,
        kind: `System ${formatCarouselNumber(carousel.number)}`,
        meta: [carousel.project, slidesLabel(carousel)].filter(Boolean).join(" · "),
        cover: carousel.cover_url,
        wide: carousel.preview_url,
        buttons
      };
    });

    return await selectionPdfResponse({ heading: "Карусели", accountLabel: mena ? "Mena" : "LA", dateLabel: todayLabel(), noun: ["карусель", "карусели", "каруселей"], items }, "nobel-carousels.pdf");
  } catch (error) {
    console.error("Carousels PDF failed", error);
    return new Response("Не получилось собрать PDF", { status: 500 });
  }
}
