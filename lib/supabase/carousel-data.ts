import { createSupabaseServerClient, hasSupabase } from "@/lib/supabase/server";
import { carouselShelf, getMockCarouselsData, normalizeFlags, SHELF_FLAG } from "@/lib/carousels";
import { CarouselRow, CarouselStatusEventRow, CarouselStatusRow, CarouselsData, ProjectKey } from "@/lib/types";

const QUERY_TIMEOUT_MS = process.env.NODE_ENV === "development" ? 3500 : 8000;

export type CarouselsPageData = CarouselsData & {
  // True when the carousel tables are not in the database yet (add-carousels.sql was not run).
  setupNeeded: boolean;
  isSignedIn: boolean;
  isPreview: boolean;
};

async function runQuery<T>(query: (signal: AbortSignal) => PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>, label: string) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), QUERY_TIMEOUT_MS);
  try {
    const result = await query(controller.signal);
    if (result.error) {
      console.error(`Supabase query failed for ${label}`, result.error);
      return { data: null as T | null, missing: result.error.code === "42P01" || result.error.code === "PGRST205" };
    }
    return { data: result.data as T, missing: false };
  } catch (error) {
    console.error(`Supabase query threw for ${label}`, error);
    return { data: null as T | null, missing: false };
  } finally {
    clearTimeout(timeoutId);
  }
}

function normalizeCarousel(row: CarouselRow): CarouselRow {
  return {
    ...row,
    project_key: (row.project_key === "mena" ? "mena" : "main") as ProjectKey,
    flags: normalizeFlags(row.flags),
    is_hidden: Boolean(row.is_hidden),
    is_archived: Boolean(row.is_archived)
  };
}

/** Carousels in «Креативы» / «Отложенные»: the main page shows them next to the reels put there. */
export async function getShelvedCarousels({ includeHidden }: { includeHidden: boolean }): Promise<CarouselRow[]> {
  if (!hasSupabase()) return getMockCarouselsData().carousels.filter((carousel) => carouselShelf(carousel) && !carousel.is_archived);
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data } = await runQuery<CarouselRow[]>((signal) => {
    let query = supabase.from("carousels").select("*").overlaps("flags", [SHELF_FLAG.creative, SHELF_FLAG.postponed]).eq("is_archived", false).order("number");
    if (!includeHidden) query = query.eq("is_hidden", false);
    return query.abortSignal(signal);
  }, "shelved-carousels");
  return (data ?? []).map(normalizeCarousel);
}

export async function getCarouselsData({ includeHidden }: { includeHidden: boolean }): Promise<CarouselsPageData> {
  if (!hasSupabase()) return { ...getMockCarouselsData(), setupNeeded: false, isSignedIn: false, isPreview: true };

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ...getMockCarouselsData(), setupNeeded: false, isSignedIn: false, isPreview: true };

  const [{ data: userData }, statuses, carousels, events] = await Promise.all([
    supabase.auth.getUser(),
    runQuery<CarouselStatusRow[]>(
      (signal) => supabase.from("carousel_statuses").select("*").order("sort_order").abortSignal(signal),
      "carousel-statuses"
    ),
    runQuery<CarouselRow[]>((signal) => {
      let query = supabase.from("carousels").select("*").order("number");
      if (!includeHidden) query = query.eq("is_hidden", false);
      return query.abortSignal(signal);
    }, "carousels"),
    runQuery<CarouselStatusEventRow[]>(
      (signal) => supabase.from("carousel_status_events").select("*").order("changed_at", { ascending: false }).limit(2000).abortSignal(signal),
      "carousel-status-events"
    )
  ]);

  return {
    statuses: statuses.data ?? [],
    carousels: (carousels.data ?? []).map(normalizeCarousel),
    events: events.data ?? [],
    setupNeeded: statuses.missing || carousels.missing,
    isSignedIn: Boolean(userData?.user),
    isPreview: false
  };
}
