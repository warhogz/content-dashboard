import { monthWeeks, planDate, plannerDayOrder, plannerWeekOrder, planWeekPlace, shiftMonday, toIsoDate } from "@/lib/plan/dates";
import { isReelType } from "@/lib/reels";
import { ARCHIVE_STATUS_SLUG, type CarouselRow, type PlannedDay, type PlannedWeek, type ProjectKey } from "@/lib/types";

/*
  Client-side model of the plan. Every slot of the plan is addressed by a string key
  "account|2026-12|week_2|tuesday|0" where the last part is 0 for the main reel and 1 for the backup.
  2 is a second backup: older days still have it and keep it, but a new one cannot be put there.
  It mirrors plan_weeks + plan_entries one to one (role main ⇔ position 0).
*/

/** What sits in a plan slot: a reel (Рилс, YouTube), a feed carousel / post («Карусели») or a System Carousel. */
export type PlanKind = "reel" | "post" | "carousel";

/** System Carousels live in their own table; in the plan their id is "c:<uuid>" so it never clashes with a card id. */
export const CAROUSEL_ITEM_PREFIX = "c:";
export const isCarouselItem = (id: string) => id.startsWith(CAROUSEL_ITEM_PREFIX);
export const carouselItemId = (uuid: string) => CAROUSEL_ITEM_PREFIX + uuid;
export const carouselUuid = (id: string) => id.slice(CAROUSEL_ITEM_PREFIX.length);

export const PLAN_KIND_LABEL: Record<PlanKind, string> = { reel: "Рилс", post: "Карусель", carousel: "System Carousel" };

export type PlanCard = {
  id: string;
  kind: PlanKind;
  /** Number of a System Carousel (016), otherwise null. */
  number: number | null;
  title: string;
  project_key: ProjectKey;
  thumbnail_url: string | null;
  link: string;
  type_title: string | null;
  type_slug: string | null;
  project_name: string | null;
  room_zone: string | null;
  status_slug: string | null;
  is_archived: boolean;
  created_at: string | null;
  /** Set when the reel is already posted (trial or for everyone). */
  published_at: string | null;
  ref_url: string | null;
  notes: string | null;
};

/** «не готова» — a System Carousel that is not finished yet. */
export const NOT_READY_SLUG = "not_ready";

/** In «Корзина»: archived, or the old archive status. */
export function isTrashCard(card: PlanCard) {
  return card.is_archived || card.status_slug === ARCHIVE_STATUS_SLUG;
}

/**
 * The pool for the plan picker: reels, feed carousels / posts and System Carousels that are not posted yet.
 * Reels and posts from «Корзина» are there too, after the others (archived System Carousels are not). Newest first inside each group.
 */
export function planLibrary(cards: PlanCard[]) {
  const newestFirst = (a: PlanCard, b: PlanCard) => ((a.created_at || "") < (b.created_at || "") ? 1 : -1);
  const usable = cards.filter((card) => !card.published_at && !(card.kind === "carousel" && card.is_archived));
  // Reels put aside into «Креативы» / «Отложенные» come after those in work, before the trash.
  const aside = (card: PlanCard) => card.kind !== "carousel" && (card.status_slug === "creative" || card.status_slug === "postponed");
  const live = usable.filter((card) => !isTrashCard(card) && !aside(card)).sort(newestFirst);
  const putAside = usable.filter((card) => !isTrashCard(card) && aside(card)).sort(newestFirst);
  const trash = usable.filter(isTrashCard).sort(newestFirst);
  return [...live, ...putAside, ...trash].map((card) => card.id);
}

export type SlotPos = 0 | 1 | 2;

export type SlotRef = {
  account: ProjectKey;
  month: string;
  week: PlannedWeek;
  day: PlannedDay;
  pos: SlotPos;
};

/** slot key → card id */
export type PlanSlots = Record<string, string>;

export type PlanSnapshot = {
  slots: PlanSlots;
  cards: Record<string, PlanCard>;
  /** Cards that can be put into the plan (not in trash, not hidden), newest first. Empty on the public page. */
  library: string[];
};

export const SLOT_POSITIONS: SlotPos[] = [0, 1, 2];

export function slotKey(ref: SlotRef) {
  return `${ref.account}|${ref.month}|${ref.week}|${ref.day}|${ref.pos}`;
}

export function parseSlotKey(key: string): SlotRef {
  const [account, month, week, day, pos] = key.split("|");
  return { account: account as ProjectKey, month, week: week as PlannedWeek, day: day as PlannedDay, pos: Number(pos) as SlotPos };
}

export function sameWeek(a: SlotRef, b: SlotRef) {
  return a.account === b.account && a.month === b.month && a.week === b.week;
}

export function weekPrefix(account: ProjectKey, month: string, week: PlannedWeek) {
  return `${account}|${month}|${week}|`;
}

/** Months (keys, ascending) that have at least one planned reel for the account. */
export function plannedMonths(slots: PlanSlots, account: ProjectKey) {
  const months = new Set<string>();
  for (const key of Object.keys(slots)) {
    const [slotAccount, month] = key.split("|");
    if (slotAccount === account) months.add(month);
  }
  return Array.from(months).sort();
}

/** Weeks to show for a month: the calendar weeks plus any extra week that already has entries. */
export function visibleWeeks(slots: PlanSlots, account: ProjectKey, month: string) {
  const weeks = new Set(monthWeeks(month));
  for (const week of plannerWeekOrder) {
    const prefix = weekPrefix(account, month, week);
    if (Object.keys(slots).some((key) => key.startsWith(prefix))) weeks.add(week);
  }
  return plannerWeekOrder.filter((week) => weeks.has(week));
}

export function weekFilledCount(slots: PlanSlots, account: ProjectKey, month: string, week: PlannedWeek) {
  return plannerDayOrder.filter((day) => slots[slotKey({ account, month, week, day, pos: 0 })]).length;
}

/** Ids of cards used anywhere in the account's plan. */
export function plannedCardIds(slots: PlanSlots, account: ProjectKey) {
  const ids = new Set<string>();
  for (const [key, cardId] of Object.entries(slots)) {
    if (key.startsWith(`${account}|`)) ids.add(cardId);
  }
  return ids;
}

/**
 * Put a card into a slot (or empty it with null). A card can be used only once per week,
 * so if it already sits in another slot of the same week it moves here.
 */
export function applySet(slots: PlanSlots, ref: SlotRef, cardId: string | null): PlanSlots {
  const next = { ...slots };
  const key = slotKey(ref);
  if (cardId) {
    const prefix = weekPrefix(ref.account, ref.month, ref.week);
    for (const [otherKey, otherCard] of Object.entries(next)) {
      if (otherKey !== key && otherCard === cardId && otherKey.startsWith(prefix)) delete next[otherKey];
    }
    next[key] = cardId;
  } else {
    delete next[key];
  }
  return next;
}

/** Move the card of `from` into `to`; whatever was in `to` goes back to `from` (a swap). */
export function applyMove(slots: PlanSlots, from: SlotRef, to: SlotRef): PlanSlots {
  const fromKey = slotKey(from);
  const toKey = slotKey(to);
  const moving = slots[fromKey];
  if (!moving || fromKey === toKey) return slots;
  const other = slots[toKey] || null;

  let next = { ...slots };
  delete next[fromKey];
  delete next[toKey];
  next = applySet(next, to, moving);
  if (other) next = applySet(next, from, other);
  return next;
}

export function applyClearWeek(slots: PlanSlots, account: ProjectKey, month: string, week: PlannedWeek): PlanSlots {
  const prefix = weekPrefix(account, month, week);
  return Object.fromEntries(Object.entries(slots).filter(([key]) => !key.startsWith(prefix)));
}

/** Slots in reading order, day by day: a month week by week, or one week of it. */
export function monthSlotOrder(slots: PlanSlots, account: ProjectKey, month: string, pos: SlotPos, only: PlannedWeek | null = null) {
  return (only ? [only] : visibleWeeks(slots, account, month)).flatMap((week) => plannerDayOrder.map((day) => ({ account, month, week, day, pos }) satisfies SlotRef));
}

export function firstEmptySlot(slots: PlanSlots, order: SlotRef[], after?: SlotRef | null) {
  const start = after ? order.findIndex((ref) => slotKey(ref) === slotKey(after)) + 1 : 0;
  return order.slice(start).find((ref) => !slots[slotKey(ref)]) || null;
}

export function slotDate(ref: Pick<SlotRef, "month" | "week" | "day">) {
  return planDate(ref.month, ref.week, ref.day);
}

type Relation = { title?: string | null; slug?: string | null } | null | undefined;

function firstRelation(value: unknown): Relation {
  return (Array.isArray(value) ? value[0] : value) as Relation;
}

function text(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** A row of `cards` (with joined `type` and `status`) → the small shape the plan needs. */
export function toPlanCard(row: Record<string, unknown>): PlanCard {
  const type = { slug: text(firstRelation(row.type)?.slug), title: text(firstRelation(row.type)?.title) };
  return {
    id: String(row.id || ""),
    kind: isReelType(type) ? "reel" : "post",
    number: null,
    title: text(row.title) || "Без названия",
    project_key: row.project_key === "mena" ? "mena" : "main",
    thumbnail_url: text(row.thumbnail_url),
    link: text(row.link) || "",
    type_title: text(firstRelation(row.type)?.title),
    type_slug: text(firstRelation(row.type)?.slug),
    project_name: text(row.project_name),
    room_zone: text(row.room_zone),
    status_slug: text(firstRelation(row.status)?.slug),
    is_archived: Boolean(row.is_archived),
    created_at: text(row.created_at),
    published_at: text(row.published_at),
    ref_url: text(row.ref_url),
    notes: text(row.notes)
  };
}

/** A System Carousel → the same shape. `statusSlug` is the slug of its carousel status. */
export function carouselToPlanCard(row: CarouselRow, statusSlug: string | null): PlanCard {
  const status = row.flags?.includes("trial") ? "trial" : statusSlug === "ready" || statusSlug === "published" ? statusSlug : NOT_READY_SLUG;
  return {
    id: carouselItemId(row.id),
    kind: "carousel",
    number: row.number,
    title: row.title || "Без названия",
    project_key: row.project_key === "mena" ? "mena" : "main",
    thumbnail_url: text(row.cover_url) || text(row.preview_url),
    link: text(row.dropbox_url) || "",
    type_title: PLAN_KIND_LABEL.carousel,
    type_slug: "system_carousel",
    project_name: text(row.project),
    room_zone: null,
    status_slug: status,
    is_archived: Boolean(row.is_archived),
    created_at: text(row.created_at) || text(row.created_on),
    published_at: text(row.published_at),
    ref_url: null,
    notes: text(row.notes)
  };
}

/** Where the card already sits in the same week as `ref` (other than `ref` itself), if anywhere. */
export function findInWeek(slots: PlanSlots, ref: SlotRef, cardId: string) {
  const prefix = weekPrefix(ref.account, ref.month, ref.week);
  const own = slotKey(ref);
  const key = Object.keys(slots).find((other) => other !== own && other.startsWith(prefix) && slots[other] === cardId);
  return key ? parseSlotKey(key) : null;
}

/** Counts for the stat tiles: a month, or only the given weeks of it. */
export function monthStats(slots: PlanSlots, account: ProjectKey, month: string, weeks: PlannedWeek[] = visibleWeeks(slots, account, month)) {
  let planned = 0;
  let backups = 0;
  for (const week of weeks) {
    for (const day of plannerDayOrder) {
      if (slots[slotKey({ account, month, week, day, pos: 0 })]) planned += 1;
      if (slots[slotKey({ account, month, week, day, pos: 1 })]) backups += 1;
      if (slots[slotKey({ account, month, week, day, pos: 2 })]) backups += 1;
    }
  }
  const total = weeks.length * plannerDayOrder.length;
  return { planned, total, backups, empty: total - planned };
}

/**
 * Which week «Неделя» opens by itself (its Monday), so nobody has to look for it:
 * this week if something stands in it; else the last filled week before it; else the nearest filled one ahead;
 * with an empty plan, this week. On Saturday and Sunday the coming week goes first, as in «Эта неделя» on the main page.
 */
export function weekToOpen(slots: PlanSlots, account: ProjectKey, today: string) {
  const current = planWeekPlace(today)!.monday;
  const filled = new Set<string>();
  for (const key of Object.keys(slots)) {
    const ref = parseSlotKey(key);
    const monday = ref.account === account ? planDate(ref.month, ref.week, "monday") : null;
    if (monday) filled.add(toIsoDate(monday));
  }
  const next = shiftMonday(current, 1);
  if (today >= toIsoDate(addDays(current, 5)) && filled.has(next)) return next;
  if (filled.has(current)) return current;
  const mondays = Array.from(filled).sort();
  return mondays.filter((monday) => monday < current).at(-1) ?? mondays.find((monday) => monday > current) ?? current;
}

function addDays(iso: string, days: number) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day + days);
}
