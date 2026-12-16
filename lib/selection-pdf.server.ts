import "server-only";
import { loadPdfWideImages, loadPlanPdfCovers } from "@/lib/plan/pdf-covers.server";
import { renderSelectionPdf, selectionTitle, type SelectionInput } from "@/lib/selection-pdf";
import { calendarDay } from "@/lib/time";

const MONTHS_GEN = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

export function todayLabel() {
  const day = calendarDay(new Date());
  return day ? `${day.day} ${MONTHS_GEN[day.month]} ${day.year}` : "";
}

/** ids=a,b,c → at most 200 ids, in the order given. */
export function idsFrom(value: string | null) {
  return (value || "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean)
    .slice(0, 200);
}

/** The file as a download: covers first, then the PDF, sent in parts (Vercel cuts plain answers at 4.5 MB). */
export async function selectionPdfResponse(input: SelectionInput, fileName: string) {
  const [covers, wide] = await Promise.all([
    loadPlanPdfCovers(input.items.map((item) => ({ id: item.id, link: item.cover, big: true }))),
    loadPdfWideImages(input.items.map((item) => ({ id: item.id, link: item.wide ?? null })))
  ]);
  const file = await renderSelectionPdf(input, { covers, wide });
  const body = new ReadableStream({
    start(controller) {
      for (let at = 0; at < file.length; at += 65536) controller.enqueue(new Uint8Array(file.subarray(at, at + 65536)));
      controller.close();
    }
  });
  return new Response(body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(`${selectionTitle(input)}.pdf`)}`,
      // The button loads the file once to check it and then saves the same address from the browser cache.
      "Cache-Control": "private, max-age=120"
    }
  });
}
