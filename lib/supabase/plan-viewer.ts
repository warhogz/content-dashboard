"use server";

import { getMockCarouselsData, normalizeFlags } from "@/lib/carousels";
import { getMockData } from "@/lib/mock-data";
import { carouselUuid, isCarouselItem } from "@/lib/plan/board";
import { createSupabaseServerClient, hasSupabase } from "@/lib/supabase/server";
import type { CardTypeRow, CarouselRow, CarouselStatusEventRow, CarouselStatusRow, ContentCard, StatusRow } from "@/lib/types";

/** What «Раскрыть» in the Plan needs to show the same window as on the Reels / Carousels pages. */
export type PlanViewerItem =
  | { ok: true; kind: "card"; preview: boolean; card: ContentCard; statuses: StatusRow[]; types: CardTypeRow[] }
  | { ok: true; kind: "carousel"; preview: boolean; carousel: CarouselRow; statuses: CarouselStatusRow[]; events: CarouselStatusEventRow[] }
  | { ok: false; message: string };

const NOT_FOUND = { ok: false, message: "Не нашли эту карточку. Обнови страницу." } as const;

function mockItem(itemId: string): PlanViewerItem {
  if (isCarouselItem(itemId)) {
    const data = getMockCarouselsData();
    const carousel = data.carousels.find((row) => row.id === carouselUuid(itemId));
    return carousel ? { ok: true, kind: "carousel", preview: true, carousel, statuses: data.statuses, events: data.events.filter((event) => event.carousel_id === carousel.id) } : NOT_FOUND;
  }
  const data = getMockData();
  const card = data.cards.find((row) => row.id === itemId);
  return card ? { ok: true, kind: "card", preview: true, card, statuses: data.statuses, types: data.types } : NOT_FOUND;
}

/** Loads one planned item (a card id, or "c:<uuid>" for a System Carousel). Read-only. */
export async function loadPlanViewerItem(itemId: string): Promise<PlanViewerItem> {
  if (!hasSupabase()) return mockItem(itemId);
  const supabase = await createSupabaseServerClient();
  if (!supabase) return mockItem(itemId);

  if (isCarouselItem(itemId)) {
    const id = carouselUuid(itemId);
    if (!/^[0-9a-f-]{36}$/i.test(id)) return NOT_FOUND;
    const [carousel, statuses, events] = await Promise.all([
      supabase.from("carousels").select("*").eq("id", id).maybeSingle(),
      supabase.from("carousel_statuses").select("*").order("sort_order"),
      supabase.from("carousel_status_events").select("*").eq("carousel_id", id).order("changed_at", { ascending: false }).limit(200)
    ]);
    if (!carousel.data) return NOT_FOUND;
    const row = carousel.data as CarouselRow;
    return {
      ok: true,
      kind: "carousel",
      preview: false,
      carousel: { ...row, flags: normalizeFlags(row.flags), is_hidden: Boolean(row.is_hidden), is_archived: Boolean(row.is_archived) },
      statuses: (statuses.data ?? []) as CarouselStatusRow[],
      events: (events.data ?? []) as CarouselStatusEventRow[]
    };
  }

  if (!/^[0-9a-f-]{36}$/i.test(itemId)) return NOT_FOUND;
  const [card, statuses, types] = await Promise.all([
    supabase.from("cards").select("*, status:statuses!cards_status_id_fkey(*), type:card_types(*)").eq("id", itemId).maybeSingle(),
    supabase.from("statuses").select("*").eq("is_active", true).order("sort_order"),
    supabase.from("card_types").select("*").eq("is_active", true).order("sort_order")
  ]);
  if (!card.data) return NOT_FOUND;
  const row = card.data as ContentCard;
  return {
    ok: true,
    kind: "card",
    preview: false,
    card: { ...row, project_key: row.project_key || "main" },
    statuses: (statuses.data ?? []) as StatusRow[],
    types: (types.data ?? []) as CardTypeRow[]
  };
}
