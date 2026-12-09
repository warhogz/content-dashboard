import { calendarDay } from "@/lib/time";
import { ARCHIVE_STATUS_SLUG, ContentCard, StatusRow } from "@/lib/types";

/* ---------- The three states of a reel ---------- */

export type ReelState = "ready" | "trial" | "trash";

export const REEL_STATES: Array<{ value: ReelState; label: string; short: string; color: string }> = [
  { value: "ready", label: "Готов к публикации", short: "Готов", color: "var(--state-ready)" },
  { value: "trial", label: "Пробный режим", short: "Пробный", color: "var(--state-trial)" },
  { value: "trash", label: "Корзина", short: "Корзина", color: "var(--state-trash)" }
];

export const TRIAL_STATUS_SLUG = "trial";
export const READY_STATUS_SLUG = "done";

export function reelStateMeta(state: ReelState) {
  return REEL_STATES.find((item) => item.value === state) ?? REEL_STATES[0];
}

// Any old status (in work, on revisions, ...) counts as "ready" — they were all moved there.
export function reelState(card: ContentCard, statusById: Map<string, StatusRow>): ReelState {
  const slug = statusById.get(card.status_id)?.slug ?? card.status?.slug;
  if (card.is_archived || slug === ARCHIVE_STATUS_SLUG) return "trash";
  if (slug === TRIAL_STATUS_SLUG) return "trial";
  return "ready";
}

/* ---------- "New" mark: the first week after a reel is added ---------- */

export const NEW_FOR_DAYS = 7;

export function isNewReel(card: ContentCard, now = Date.now()) {
  if (!card.created_at) return false;
  const created = new Date(card.created_at).getTime();
  return Number.isFinite(created) && now - created < NEW_FOR_DAYS * 86_400_000;
}

export function stateDate(card: ContentCard) {
  if (card.is_archived && card.archived_at) return card.archived_at;
  return card.status_changed_at || card.updated_at || card.created_at || null;
}

function time(value: string | null | undefined) {
  if (!value) return 0;
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? t : 0;
}

// New reels first, then pinned, then the most recent status change.
export function sortReels(cards: ContentCard[], now = Date.now()) {
  return [...cards].sort((a, b) => {
    const newDiff = Number(isNewReel(b, now)) - Number(isNewReel(a, now));
    if (newDiff) return newDiff;
    const pinDiff = Number(b.is_pinned) - Number(a.is_pinned);
    if (pinDiff) return pinDiff;
    return time(stateDate(b)) - time(stateDate(a)) || time(b.created_at) - time(a.created_at);
  });
}

/* ---------- Dates ---------- */

const MONTHS = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];

export function shortDate(value: string | null | undefined) {
  if (!value) return "";
  const day = calendarDay(value);
  if (!day) return "";
  const sameYear = day.year === calendarDay()?.year;
  return `${day.day} ${MONTHS[day.month]}${sameYear ? "" : ` ${day.year}`}`;
}

/* ---------- REF links ---------- */

// Instagram's "Copy link" adds "?igsh=..." / "?utm_source=..." after the reel address.
// Returns the clean link, or the same text if it is not an Instagram link.
export function cleanRefUrl(value: string) {
  const text = value.trim();
  if (!text) return "";
  try {
    const url = new URL(text.startsWith("http") ? text : `https://${text}`);
    const host = url.hostname.replace(/^www\./, "");
    if (host === "instagram.com" || host === "instagr.am") {
      url.search = "";
      url.hash = "";
      url.hostname = "www.instagram.com";
      url.protocol = "https:";
      let path = url.pathname.replace(/\/{2,}/g, "/");
      if (!path.endsWith("/")) path += "/";
      url.pathname = path;
      return url.toString();
    }
    return text;
  } catch {
    return text;
  }
}

// True when a saved REF link still carries the "?..." tail.
export function refNeedsCleaning(value: string | null | undefined) {
  if (!value) return false;
  return cleanRefUrl(value) !== value.trim();
}

/* ---------- Downloads ---------- */

export function downloadUrl(link: string | null | undefined) {
  if (!link) return null;
  return `/api/reel-download?url=${encodeURIComponent(link)}`;
}

/* ---------- Which cards are reels ----------
   The cards table also holds old posts and carousels from the former feed (types Carousel and Post).
   Carousels now have their own section, so the Reels section shows only video formats.
   Nothing is deleted: the old cards simply are not listed here. */

const NOT_REEL_TYPE_SLUGS = new Set(["carousel", "post"]);
const NOT_REEL_TYPE_TITLE = /carousel|карусел|\bposts?\b|пост/i;

export function isReelType(type?: { slug?: string | null; title?: string | null } | null) {
  if (!type) return true;
  if (NOT_REEL_TYPE_SLUGS.has((type.slug || "").toLowerCase())) return false;
  return !NOT_REEL_TYPE_TITLE.test(type.title || "");
}

/** Format name for people: «Рилс», «YouTube», «Карусель», «Пост». */
export function formatLabel(type?: { slug?: string | null; title?: string | null } | null) {
  const slug = (type?.slug || "").toLowerCase();
  if (slug === "reels") return "Рилс";
  if (slug === "youtube") return "YouTube";
  if (slug === "carousel") return "Карусель";
  if (slug === "post") return "Пост";
  return type?.title || "";
}
