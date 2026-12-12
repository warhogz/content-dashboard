import { NextRequest } from "next/server";
import { isValidMonthKey, plannerWeekOrder } from "@/lib/plan/dates";
import { planPdfDays, planPdfTitle, renderPlanPdf, type PlanPdfInput } from "@/lib/plan/pdf";
import { loadPlanPdfCovers } from "@/lib/plan/pdf-covers.server";
import { getPlanSnapshot } from "@/lib/supabase/planner-data";
import { todayIso } from "@/lib/time";
import { serverTimeZone } from "@/lib/time.server";
import type { PlannedWeek, ProjectKey } from "@/lib/types";

// The plan as a PDF for phones (see lib/plan/pdf.tsx). Open to everyone, like the Plan page itself.
// ?account=main|mena&month=2026-12[&week=week_2]

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams;
  const account: ProjectKey = query.get("account") === "mena" ? "mena" : "main";
  const month = query.get("month");
  const weekParam = query.get("week");
  if (!isValidMonthKey(month)) return new Response("Не указан месяц", { status: 400 });
  if (weekParam && !plannerWeekOrder.includes(weekParam as PlannedWeek)) return new Response("Нет такой недели", { status: 400 });

  try {
    await serverTimeZone();
    const { slots, cards } = await getPlanSnapshot({ withLibrary: false });
    const input: PlanPdfInput = { account, accountLabel: account === "mena" ? "Mena" : "LA", month, week: (weekParam as PlannedWeek) || null, slots, cards, today: todayIso(), siteUrl: `${request.nextUrl.origin}/plan?month=${month}` };

    const wanted = new Map<string, { id: string; link: string | null; big: boolean }>();
    for (const day of planPdfDays(input)) {
      for (const card of day.backups) if (!wanted.has(card.id)) wanted.set(card.id, { id: card.id, link: card.thumbnail_url, big: false });
      if (day.main) wanted.set(day.main.id, { id: day.main.id, link: day.main.thumbnail_url, big: true });
    }
    const file = await renderPlanPdf(input, await loadPlanPdfCovers([...wanted.values()]));

    // Sent as a stream: Vercel cuts plain answers at 4.5 MB.
    const body = new ReadableStream({
      start(controller) {
        for (let at = 0; at < file.length; at += 65536) controller.enqueue(new Uint8Array(file.subarray(at, at + 65536)));
        controller.close();
      }
    });
    return new Response(body, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="nobel-plan.pdf"; filename*=UTF-8''${encodeURIComponent(`${planPdfTitle(input)}.pdf`)}`,
        // The button loads the file once to check it and then saves the same address from the browser cache.
        "Cache-Control": "private, max-age=120"
      }
    });
  } catch (error) {
    console.error("Plan PDF failed", error);
    return new Response("Не получилось собрать PDF", { status: 500 });
  }
}
