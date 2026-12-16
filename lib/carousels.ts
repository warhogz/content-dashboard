import { calendarDay } from "@/lib/time";
import { CarouselFlag, CarouselRow, CarouselStatusRow, CarouselsData } from "@/lib/types";

/* ---------- Statuses ---------- */

// The site relies on these slugs; their titles and colors can be changed freely.
export const CAROUSEL_SLUG = {
  idea: "idea",
  ready: "ready",
  published: "published"
} as const;

// Only two working statuses: «Не готово» and «Готово». What a carousel is waiting for goes into labels.
export const DEFAULT_CAROUSEL_STATUSES: Array<Pick<CarouselStatusRow, "title" | "slug" | "color" | "sort_order">> = [
  { title: "Не готово", slug: "idea", color: "#d08a2e", sort_order: 1 },
  { title: "Готово", slug: "ready", color: "#22c55e", sort_order: 2 },
  { title: "Опубликовано", slug: "published", color: "#2f7d4f", sort_order: 3 }
];

/* ---------- Labels («плашки»): what the carousel is waiting for ---------- */

export const CAROUSEL_FLAGS: Array<{ value: CarouselFlag; label: string; color: string }> = [
  { value: "urgent", label: "срочно", color: "#ef4444" },
  { value: "trial", label: "пробный режим", color: "#b8632a" },
  { value: "need_text", label: "нужен текст", color: "#f97316" },
  { value: "waiting_review", label: "ждём проверки", color: "#eab308" },
  { value: "no_photos", label: "нет фото / рендеров", color: "#f97316" },
  { value: "need_drawing", label: "нужен чертёж", color: "#f97316" },
  { value: "need_video", label: "нужно видео", color: "#f97316" },
  { value: "waiting_reply", label: "ждём ответа", color: "#eab308" }
];

/* ---------- «Креативы» and «Отложенные»: a carousel put aside, out of the board ---------- */

export type CarouselShelf = "creative" | "postponed";

// Kept among the labels as a hidden mark, so no new column is needed; it is never shown as a label.
export const SHELF_FLAG: Record<CarouselShelf, string> = { creative: "shelf:creative", postponed: "shelf:postponed" };
export const SHELF_TITLE: Record<CarouselShelf, string> = { creative: "Креативы", postponed: "Отложенные" };
export const isShelfFlag = (flag: CarouselFlag) => flag.startsWith("shelf:");

export function carouselShelf(carousel: Pick<CarouselRow, "flags">): CarouselShelf | null {
  if (carousel.flags?.includes(SHELF_FLAG.creative)) return "creative";
  if (carousel.flags?.includes(SHELF_FLAG.postponed)) return "postponed";
  return null;
}

/** The labels to show: without the hidden mark of «Креативы» / «Отложенные». */
export const shownFlags = (flags: CarouselFlag[]) => flags.filter((flag) => !isShelfFlag(flag));

/** Labels with the carousel moved to `shelf` (null = back to work). */
export function withShelf(flags: CarouselFlag[], shelf: CarouselShelf | null): CarouselFlag[] {
  const rest = shownFlags(normalizeFlags(flags));
  return normalizeFlags(shelf ? [...rest, SHELF_FLAG[shelf]] : rest);
}

/** Color of a label someone typed in («ждём текст от Ксюши»). */
export const CUSTOM_FLAG_COLOR = "#c07a2c";
export const FLAG_MAX_LENGTH = 60;
const FLAG_MAX_COUNT = 12;

const BUILT_IN = new Map(CAROUSEL_FLAGS.map((flag) => [flag.value, flag]));

/** Clean one label: a built-in value stays as it is; typed text is trimmed, one line, at most 60 characters. */
export function cleanFlag(value: unknown): CarouselFlag | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/\s+/g, " ").trim().slice(0, FLAG_MAX_LENGTH).trim();
  if (!text) return null;
  const builtIn = CAROUSEL_FLAGS.find((flag) => flag.value === text || flag.label.toLowerCase() === text.toLowerCase());
  return builtIn ? builtIn.value : text;
}

/** Built-in labels first (in their order), then typed ones as given; no repeats, at most 12. */
export function normalizeFlags(value: unknown): CarouselFlag[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const cleaned: CarouselFlag[] = [];
  for (const item of value) {
    const flag = cleanFlag(item);
    if (!flag || seen.has(flag.toLowerCase())) continue;
    seen.add(flag.toLowerCase());
    cleaned.push(flag);
  }
  const builtIn = CAROUSEL_FLAGS.map((flag) => flag.value).filter((flag) => cleaned.includes(flag));
  const custom = cleaned.filter((flag) => !BUILT_IN.has(flag) && !isShelfFlag(flag));
  // The hidden mark of «Креативы» / «Отложенные» is kept whatever the number of labels.
  const shelf = cleaned.filter(isShelfFlag).slice(0, 1);
  return [...builtIn, ...custom].slice(0, FLAG_MAX_COUNT).concat(shelf);
}

export function isCustomFlag(flag: CarouselFlag) {
  return !BUILT_IN.has(flag);
}

export function flagMeta(flag: CarouselFlag) {
  return BUILT_IN.get(flag) ?? { value: flag, label: flag, color: CUSTOM_FLAG_COLOR };
}

/** Every typed label in use, most used first — offered as ready chips next to the built-in ones. */
export function customFlags(carousels: Array<Pick<CarouselRow, "flags">>) {
  const counts = new Map<string, number>();
  for (const carousel of carousels) for (const flag of carousel.flags || []) if (isCustomFlag(flag) && !isShelfFlag(flag)) counts.set(flag, (counts.get(flag) || 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ru")).map(([flag]) => flag);
}

/* ---------- Formatting ---------- */

export function formatCarouselNumber(value: number) {
  return String(value).padStart(3, "0");
}

const MONTHS_SHORT = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];

function parseDay(value: string) {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
}

export function formatShortDate(value: string | null | undefined) {
  if (!value) return "";
  const parsed = value.length > 10 ? calendarDay(value) : parseDay(value);
  if (!parsed || (parsed instanceof Date && Number.isNaN(parsed.getTime()))) return "";
  const day = parsed instanceof Date ? { year: parsed.getFullYear(), month: parsed.getMonth(), day: parsed.getDate() } : parsed;
  const sameYear = day.year === calendarDay()?.year;
  return `${day.day} ${MONTHS_SHORT[day.month]}${sameYear ? "" : ` ${day.year}`}`;
}

export function slidesLabel(carousel: Pick<CarouselRow, "slides_count" | "videos_count">) {
  const parts: string[] = [];
  if (carousel.slides_count) parts.push(`${carousel.slides_count} ${plural(carousel.slides_count, "слайд", "слайда", "слайдов")}`);
  if (carousel.videos_count) parts.push(`${carousel.videos_count} видео`);
  return parts.join(" · ");
}

export function plural(value: number, one: string, few: string, many: string) {
  const mod10 = value % 10;
  const mod100 = value % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

/* ---------- Time ---------- */

function startOfDay(date: Date) {
  const day = calendarDay(date);
  return day ? new Date(day.year, day.month, day.day) : new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function daysInStatus(carousel: Pick<CarouselRow, "status_changed_at">, now = new Date()) {
  const changed = new Date(carousel.status_changed_at);
  if (Number.isNaN(changed.getTime())) return 0;
  return Math.max(0, Math.round((startOfDay(now).getTime() - startOfDay(changed).getTime()) / 86_400_000));
}

function weekBounds(now: Date) {
  const today = startOfDay(now);
  const shift = (today.getDay() + 6) % 7; // Monday = 0
  const monday = new Date(today);
  monday.setDate(today.getDate() - shift);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return { monday, sunday };
}

export const STUCK_AFTER_DAYS = 7;

export type HotReason = "urgent" | "stuck" | "publish_this_week";

export function hotReasons(carousel: CarouselRow, status: CarouselStatusRow | undefined, now = new Date()): HotReason[] {
  const reasons: HotReason[] = [];
  const slug = status?.slug;
  if (slug === CAROUSEL_SLUG.published || carousel.is_archived) return reasons;

  if (carousel.flags.includes("urgent")) reasons.push("urgent");
  if (slug !== CAROUSEL_SLUG.ready && daysInStatus(carousel, now) > STUCK_AFTER_DAYS) reasons.push("stuck");

  if (slug === CAROUSEL_SLUG.ready && carousel.publish_on) {
    const day = parseDay(carousel.publish_on);
    const { monday, sunday } = weekBounds(now);
    if (day && day >= monday && day <= sunday) reasons.push("publish_this_week");
  }

  return reasons;
}

export function hotReasonLabel(reason: HotReason, carousel: CarouselRow, now = new Date()) {
  if (reason === "urgent") return "срочно";
  if (reason === "stuck") return `${daysInStatus(carousel, now)} дн. в статусе`;
  return `публикация ${formatShortDate(carousel.publish_on)}`;
}

/* ---------- Summary for Telegram ---------- */

export function buildSummary(carousels: CarouselRow[], statuses: CarouselStatusRow[]) {
  const lines: string[] = [];
  for (const status of statuses) {
    if (status.slug === CAROUSEL_SLUG.published) continue;
    const items = carousels
      .filter((carousel) => carousel.status_id === status.id && !carousel.is_archived)
      .sort((a, b) => a.number - b.number)
      .map((carousel) => `${formatCarouselNumber(carousel.number)} ${carousel.title}`);
    if (items.length) lines.push(`${status.title}: ${items.join(", ")}`);
  }
  return lines.join("\n");
}

/* ---------- Links ---------- */

export const CAROUSEL_LINKS: Array<{ key: "dropbox_url" | "figma_url" | "texts_url" | "instagram_url"; label: string; short: string }> = [
  { key: "dropbox_url", label: "Открыть папку в Dropbox", short: "Dropbox" },
  { key: "figma_url", label: "Figma", short: "Figma" },
  { key: "texts_url", label: "Тексты", short: "Тексты" },
  { key: "instagram_url", label: "Пост в Instagram", short: "Instagram" }
];

/* ---------- Local preview data (used only when Supabase is not configured) ---------- */

const MOCK_ROWS: Array<[number, string, string | null, number, number, string]> = [
  [3, "Kitchen Verde Alpi", null, 13, 0, "ready"],
  [4, "Kitchen Traonyx", null, 12, 0, "ready"],
  [5, "Kitchen Warm Timber", null, 9, 0, "ready"],
  [6, "The Wave", null, 16, 0, "ready"],
  [7, "Gym", null, 12, 0, "ready"],
  [8, "Fireplaces", null, 12, 0, "ready"],
  [9, "Lounge Violet Stone", "Florence", 12, 1, "ready"],
  [10, "Staircases", null, 11, 0, "ready"],
  [11, "Fire Lounge", "Dona Rosa", 11, 2, "ready"],
  [12, "Brass Living Room", null, 12, 2, "ready"],
  [13, "White Yacht", null, 11, 1, "ready"],
  [14, "Private Cinema", null, 12, 2, "ready"],
  [15, "Office Facade", "Golovinski", 14, 2, "ready"],
  [16, "Family Room", "Dona Rosa", 12, 1, "idea"],
  [17, "Sunken Lounge", "Mulholland", 11, 0, "idea"],
  [18, "Soft Forms", "Club Villa", 11, 1, "idea"]
];

export function getMockCarouselsData(): CarouselsData {
  const statuses: CarouselStatusRow[] = DEFAULT_CAROUSEL_STATUSES.map((status) => ({
    ...status,
    id: `mock-status-${status.slug}`,
    is_active: true
  }));
  const now = new Date().toISOString();
  const today = now.slice(0, 10);

  const carousels: CarouselRow[] = MOCK_ROWS.map(([number, title, project, slides, videos, slug]) => ({
    id: `mock-carousel-${number}`,
    project_key: "main",
    number,
    title,
    project,
    cover_url: null,
    preview_url: null,
    slides_count: slides,
    videos_count: videos,
    status_id: `mock-status-${slug}`,
    status_changed_at: now,
    flags:
      slug === "idea"
        ? number === 16
          ? ["need_text", "ждём текст от Ксюши"]
          : number === 17
            ? ["ждём материал от дизайнеров"]
            : ["waiting_review"]
        : number === 8
          ? [SHELF_FLAG.creative]
          : number === 10
            ? [SHELF_FLAG.postponed]
            : [],
    dropbox_url: null,
    figma_url: null,
    texts_url: null,
    instagram_url: null,
    designer: null,
    copywriter: null,
    created_on: today,
    ready_at: null,
    publish_on: null,
    published_at: null,
    notes: null,
    is_hidden: false,
    is_archived: false,
    feed_card_id: null
  }));

  const events = carousels.map((carousel) => ({
    id: `mock-event-${carousel.number}`,
    carousel_id: carousel.id,
    status_id: carousel.status_id,
    status_title: statuses.find((status) => status.id === carousel.status_id)?.title || "",
    changed_at: now
  }));

  return { statuses, carousels, events };
}
