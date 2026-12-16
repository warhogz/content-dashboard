import { isReelType, READY_STATUS_SLUG, SHELF_STATUSES, TRIAL_STATUS_SLUG, type ReelState } from "@/lib/reels";
import { CAROUSEL_FLAGS, flagMeta, normalizeFlags, shownFlags } from "@/lib/carousels";
import { monthKeyOf, monthWeeks, planDate, planWeekOfDate, toIsoDate, weekRangeRu } from "@/lib/plan/dates";
import { getPlanMetadataCatalogs } from "@/lib/supabase/plan-catalogs";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { ARCHIVE_STATUS_SLUG, type PlannedDay, type PlannedWeek, type ProjectKey } from "@/lib/types";
import {
  duplicateCardAction,
  setReelPublishedAction,
  setReelStateAction,
  upsertCardAction
} from "@/lib/supabase/card-actions";
import { createCarouselAction, deleteCarouselStatusAction, saveCarouselStatusAction, updateCarouselAction, type CarouselPatch } from "@/lib/supabase/carousel-actions";
import { clearPlanWeekAction, movePlanSlotAction, setPlanSlotAction, type PlanSlotInput } from "@/lib/supabase/planner-actions";
import { carouselItemId, carouselUuid, isCarouselItem } from "@/lib/plan/board";
import { upsertBloggerAction } from "@/lib/supabase/blogger-actions";
import { upsertMediaOutletAction } from "@/lib/supabase/media-actions";
import { upsertPlanMetadataCatalogItemAction } from "@/lib/supabase/plan-catalog-actions";

/*
  Everything an AI agent can do on the site. The same list is served two ways:
  as MCP tools (app/api/agent/mcp) and as plain HTTP calls (app/api/agent/tools/[name]).
  Writes go through the site's own actions, so the rules are the same as in the admin.
  Nothing is deleted for good: reels and posts go to «Корзина», carousels to the archive.
*/

type Args = Record<string, unknown>;
type JsonSchema = Record<string, unknown>;

export type AgentTool = {
  name: string;
  title: string;
  description: string;
  inputSchema: JsonSchema;
  readOnly?: boolean;
  run: (args: Args) => Promise<unknown>;
};

export class ToolError extends Error {}

/* ---------- Small helpers ---------- */

function db() {
  const supabase = createSupabaseServiceClient();
  if (!supabase) throw new ToolError("База не настроена на сервере (нет SUPABASE_SERVICE_ROLE_KEY)");
  return supabase;
}

function has(args: Args, key: string) {
  return Object.prototype.hasOwnProperty.call(args, key) && args[key] !== undefined;
}

function text(args: Args, key: string, required = false) {
  const value = args[key];
  const result = value === null || value === undefined ? "" : String(value).trim();
  if (required && !result) throw new ToolError(`Нужно поле «${key}»`);
  return result;
}

function flag(args: Args, key: string) {
  const value = args[key];
  return value === true || value === "true" || value === 1 || value === "1" || value === "yes";
}

function limitOf(args: Args, fallback = 50, max = 300) {
  const value = Math.trunc(Number(args.limit));
  return Number.isFinite(value) && value > 0 ? Math.min(value, max) : fallback;
}

function account(value: unknown, fallback: ProjectKey | null = "main"): ProjectKey {
  const raw = String(value ?? "").trim().toLowerCase();
  if (!raw) {
    if (fallback) return fallback;
    throw new ToolError("Укажи аккаунт: LA или Mena");
  }
  if (raw === "main" || raw === "la") return "main";
  if (raw === "mena") return "mena";
  throw new ToolError(`Нет аккаунта «${value}». Есть: LA, Mena`);
}

const ACCOUNT_NAME: Record<ProjectKey, string> = { main: "LA", mena: "Mena" };

function optionalAccount(value: unknown) {
  return value === undefined || value === null || value === "" || String(value).toLowerCase() === "all" ? null : account(value);
}

function one<T>(value: T | T[] | null | undefined): T | null {
  return Array.isArray(value) ? value[0] ?? null : value ?? null;
}

function isoDay(value: string, field: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(new Date(`${value}T12:00:00Z`).getTime())) {
    throw new ToolError(`«${field}»: дата в виде ГГГГ-ММ-ДД, например 2026-12-10`);
  }
  return value;
}

function expectOk<T extends { ok: boolean; message?: string }>(result: T): Extract<T, { ok: true }> {
  if (!result.ok) throw new ToolError(result.message || "Не получилось");
  return result as Extract<T, { ok: true }>;
}

function form(values: Record<string, string | boolean | null | undefined>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) {
    if (value === true) data.set(key, "on");
    else if (value === false || value === null || value === undefined) continue;
    else data.set(key, value);
  }
  return data;
}

const ID = { type: "string", description: "id из списка (uuid)" };
const ACCOUNT = { type: "string", enum: ["LA", "Mena"], description: "Аккаунт Instagram: LA (основной) или Mena" };
const DATE = { type: "string", description: "Дата ГГГГ-ММ-ДД" };

/* ---------- Reels, YouTube, posts (table cards) ---------- */

const CARD_COLUMNS = [
  "id",
  "title",
  "project_key",
  "type_id",
  "status_id",
  "link",
  "thumbnail_url",
  "aspect_ratio",
  "height_px",
  "crop_mode",
  "subtitle",
  "notes",
  "is_hidden",
  "is_pinned",
  "is_archived",
  "archived_at",
  "project_name",
  "room_zone",
  "ready_for_plan",
  "created_at",
  "published_at",
  "ref_url",
  "type:card_types(slug, title)",
  "status:statuses!cards_status_id_fkey(slug, title)"
].join(", ");

type CardRow = Record<string, unknown> & {
  id: string;
  title: string;
  project_key: string | null;
  type_id: string;
  status_id: string;
  is_archived: boolean | null;
  published_at: string | null;
  type: { slug?: string; title?: string } | { slug?: string; title?: string }[] | null;
  status: { slug?: string; title?: string } | { slug?: string; title?: string }[] | null;
};

type Format = "reels" | "youtube" | "post";
const FORMAT_NAME: Record<Format, string> = { reels: "Рилс", youtube: "YouTube", post: "Карусель или пост" };

function formatOf(row: CardRow): Format | string {
  const type = one(row.type);
  const slug = (type?.slug || "").toLowerCase();
  if (slug === "reels" || slug === "youtube") return slug;
  if (!isReelType(type)) return "post";
  return slug || "reels";
}

function stateOf(row: CardRow): ReelState {
  const slug = one(row.status)?.slug;
  if (row.is_archived || slug === ARCHIVE_STATUS_SLUG) return "trash";
  if (slug === TRIAL_STATUS_SLUG) return "trial";
  if (slug === SHELF_STATUSES.creative.slug) return "creative";
  if (slug === SHELF_STATUSES.postponed.slug) return "postponed";
  return "ready";
}

const CARD_STATES = ["ready", "trial", "creative", "postponed", "trash"] as const;

function cardView(row: CardRow) {
  const format = formatOf(row);
  return {
    id: row.id,
    title: row.title,
    account: ACCOUNT_NAME[(row.project_key || "main") as ProjectKey] ?? row.project_key,
    format,
    format_name: FORMAT_NAME[format as Format] ?? one(row.type)?.title,
    state: stateOf(row),
    published_at: row.published_at,
    hidden: Boolean(row.is_hidden),
    pinned: Boolean(row.is_pinned),
    ready_for_plan: Boolean(row.ready_for_plan),
    cover_url: row.thumbnail_url ?? null,
    dropbox_link: row.link ?? null,
    ref_url: row.ref_url ?? null,
    project: row.project_name ?? null,
    room_zone: row.room_zone ?? null,
    notes: row.notes ?? null,
    created_at: row.created_at
  };
}

async function loadCard(id: string) {
  if (!id) throw new ToolError("Нужен id карточки");
  const { data, error } = await db().from("cards").select(CARD_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new ToolError(error.message);
  if (!data) throw new ToolError("Карточка не найдена");
  return data as unknown as CardRow;
}

async function typeIdFor(format: string) {
  const { data, error } = await db().from("card_types").select("id, slug, title");
  if (error) throw new ToolError(error.message);
  const types = (data ?? []) as Array<{ id: string; slug: string; title: string }>;
  const wanted = format.toLowerCase();
  const match =
    wanted === "post"
      ? types.find((type) => type.slug === "carousel") ?? types.find((type) => type.slug === "post")
      : types.find((type) => type.slug === wanted);
  if (!match) throw new ToolError(`Нет формата «${format}». Есть: reels, youtube, post`);
  return match.id;
}

async function statusIdFor(slug: string) {
  const { data } = await db().from("statuses").select("id").eq("slug", slug).maybeSingle();
  if (!data?.id) throw new ToolError(slug === TRIAL_STATUS_SLUG ? "В базе нет статуса «Пробный режим»" : "В базе нет статуса «Готов к публикации»");
  return data.id as string;
}

function publishedValue(args: Args) {
  if (!has(args, "published_date")) return undefined;
  const value = text(args, "published_date");
  if (!value) return "";
  return `${isoDay(value, "published_date")}T12:00:00.000Z`;
}

const CARD_FIELDS = {
  title: { type: "string", description: "Название" },
  account: ACCOUNT,
  format: { type: "string", enum: ["reels", "youtube", "post"], description: "reels — Рилс, youtube — YouTube, post — «Карусель или пост» (раздел «Карусели», внизу)" },
  dropbox_link: { type: "string", description: "Ссылка на папку или файл в Dropbox" },
  cover_url: { type: "string", description: "Ссылка на обложку (Dropbox или картинка). Пустая строка — убрать" },
  ref_url: { type: "string", description: "Ссылка на референс (Instagram и т. п.)" },
  project: { type: "string", description: "Проект (из списка проектов, см. site_overview)" },
  room_zone: { type: "string", description: "Зона / комната" },
  notes: { type: "string", description: "Заметка" },
  published_date: { type: "string", description: "Дата публикации ГГГГ-ММ-ДД; пустая строка — «не выложен»" },
  ready_for_plan: { type: "boolean", description: "Можно ставить в План" },
  pinned: { type: "boolean", description: "Закрепить сверху" },
  hidden: { type: "boolean", description: "Скрыть с сайта (видно только в админке)" }
};

async function findCreatedCard(title: string, link: string) {
  const { data } = await db()
    .from("cards")
    .select(CARD_COLUMNS)
    .eq("title", title)
    .eq("link", link)
    .order("created_at", { ascending: false })
    .limit(1);
  const row = (data?.[0] ?? null) as unknown as CardRow | null;
  return row ? cardView(row) : null;
}

async function planPlacements(cardId: string) {
  const { data } = await db()
    .from("plan_entries")
    .select("day_key, position, role, week:plan_weeks(project_key, month_sort_date, week_key)")
    .eq("card_id", cardId);
  return (data ?? []).flatMap((entry) => {
    const week = one(entry.week as unknown as { project_key: string; month_sort_date: string; week_key: string } | null);
    if (!week) return [];
    const month = String(week.month_sort_date).slice(0, 7);
    const date = planDate(month, week.week_key as PlannedWeek, entry.day_key as PlannedDay);
    return [{ account: ACCOUNT_NAME[week.project_key as ProjectKey], date: date ? toIsoDate(date) : null, position: POSITION_NAME[Number(entry.position)] ?? "main" }];
  });
}

/* ---------- Plan ---------- */

const POSITION_NAME = ["main", "alt1", "alt2"];
const DAY_BY_WEEKDAY: Record<number, PlannedDay> = { 1: "monday", 2: "tuesday", 3: "wednesday", 4: "thursday", 5: "friday" };
const POSITION = { type: "string", enum: ["main", "alt1", "alt2"], description: "main — основной ролик дня, alt1 — запасной. alt2 — второй запасной, он остался только в старых днях: новый туда не поставить. По умолчанию main" };

function slotOf(acc: ProjectKey, dateValue: string, positionValue: unknown, field = "date"): PlanSlotInput {
  const iso = isoDay(dateValue, field);
  const [year, month, day] = iso.split("-").map(Number);
  const weekday = new Date(year, month - 1, day).getDay();
  const dayKey = DAY_BY_WEEKDAY[weekday];
  if (!dayKey) throw new ToolError(`${iso} — не день плана. В Плане только будни: понедельник–пятница`);
  const where = planWeekOfDate(iso);
  if (!monthWeeks(where.month).includes(where.week)) throw new ToolError(`${iso} не попадает ни в одну неделю Плана`);
  const pos = POSITION_NAME.indexOf(String(positionValue || "main"));
  if (pos < 0) throw new ToolError("position: main, alt1 или alt2");
  return { account: acc, month: where.month, week: where.week, day: dayKey, pos: pos as 0 | 1 | 2 };
}

async function readPlanMonth(acc: ProjectKey, month: string) {
  const supabase = db();
  const { data: weeks, error } = await supabase
    .from("plan_weeks")
    .select("id, week_key")
    .eq("project_key", acc)
    .eq("month_sort_date", `${month}-01`);
  if (error) throw new ToolError(error.message);
  const weekKeyById = new Map((weeks ?? []).map((week) => [week.id as string, week.week_key as PlannedWeek]));
  const { data: rawEntries } = weekKeyById.size
    ? await supabase.from("plan_entries").select("*").in("plan_week_id", Array.from(weekKeyById.keys()))
    : { data: [] };
  const entries = (rawEntries ?? []) as { plan_week_id: string; card_id: string | null; carousel_id?: string | null; day_key: string; role: string; position: number }[];
  const cardIds = Array.from(new Set(entries.map((entry) => entry.card_id).filter((id): id is string => Boolean(id))));
  const carouselIds = Array.from(new Set(entries.map((entry) => entry.carousel_id).filter((id): id is string => Boolean(id))));
  const { data: cards } = cardIds.length ? await supabase.from("cards").select(CARD_COLUMNS).in("id", cardIds) : { data: [] };
  const cardById = new Map(((cards ?? []) as unknown as CardRow[]).map((row) => [row.id, row]));
  const { data: carousels } = carouselIds.length ? await supabase.from("carousels").select("*").in("id", carouselIds) : { data: [] };
  const statuses = carouselIds.length ? await carouselStatuses() : [];
  const carouselById = new Map(((carousels ?? []) as Record<string, unknown>[]).map((row) => [String(row.id), row]));

  const slot = new Map<string, PlanItem>();
  for (const entry of entries) {
    const week = weekKeyById.get(entry.plan_week_id);
    const card = entry.card_id ? cardById.get(entry.card_id) : null;
    const carousel = entry.carousel_id ? carouselById.get(entry.carousel_id) : null;
    const item = card ? shortCard(card) : carousel ? shortCarousel(carousel, statuses) : null;
    if (!week || !item) continue;
    const pos = entry.role === "main" ? 0 : Number(entry.position);
    slot.set(`${week}|${entry.day_key}|${pos}`, item);
  }

  return monthWeeks(month).map((week) => ({
    week,
    dates: weekRangeRu(month, week),
    days: (["monday", "tuesday", "wednesday", "thursday", "friday"] as PlannedDay[]).map((day) => {
      const date = planDate(month, week, day);
      return {
        date: date ? toIsoDate(date) : null,
        day,
        main: slot.get(`${week}|${day}|0`) ?? null,
        alt1: slot.get(`${week}|${day}|1`) ?? null,
        alt2: slot.get(`${week}|${day}|2`) ?? null
      };
    })
  }));
}

function shortCard(row: CardRow) {
  return { id: row.id, title: row.title, format: formatOf(row) as string, state: stateOf(row) as string, published_at: row.published_at ?? null, number: null as number | null };
}

/** A System Carousel in the Plan: its id there is "c:<uuid>". */
function shortCarousel(row: Record<string, unknown>, statuses: StatusRow[]) {
  const status = statuses.find((item) => item.id === row.status_id);
  const trial = Array.isArray(row.flags) && (row.flags as string[]).includes("trial");
  return {
    id: carouselItemId(String(row.id)),
    title: String(row.title ?? ""),
    format: "system_carousel",
    state: trial ? "trial" : status?.slug === "ready" || status?.slug === "published" ? String(status.slug) : "not_ready",
    published_at: (row.published_at as string | null) ?? null,
    number: Number(row.number) || null
  };
}

type PlanItem = ReturnType<typeof shortCard>;

/* ---------- Carousels ---------- */

type StatusRow = { id: string; slug: string; title: string; color: string; sort_order: number };

async function carouselStatuses() {
  const { data, error } = await db().from("carousel_statuses").select("id, slug, title, color, sort_order").order("sort_order");
  if (error) throw new ToolError(error.message);
  return (data ?? []) as StatusRow[];
}

function findStatus(statuses: StatusRow[], value: unknown) {
  const wanted = String(value ?? "").trim().toLowerCase();
  const status = statuses.find((item) => item.id === wanted || item.slug.toLowerCase() === wanted || item.title.toLowerCase() === wanted);
  if (!status) throw new ToolError(`Нет статуса карусели «${value}». Есть: ${statuses.map((item) => item.title).join(", ")}`);
  return status;
}

function carouselView(row: Record<string, unknown>, statuses: StatusRow[]) {
  const status = statuses.find((item) => item.id === row.status_id);
  return {
    id: row.id,
    number: row.number,
    title: row.title,
    account: ACCOUNT_NAME[(row.project_key || "main") as ProjectKey] ?? row.project_key,
    status: status?.title ?? null,
    project: row.project ?? null,
    slides_count: row.slides_count ?? null,
    videos_count: row.videos_count ?? null,
    flags: row.flags ?? [],
    labels: Array.isArray(row.flags) ? shownFlags(row.flags as string[]).map((flag) => flagMeta(flag).label) : [],
    cover_url: row.cover_url ?? null,
    preview_url: row.preview_url ?? null,
    dropbox_url: row.dropbox_url ?? null,
    figma_url: row.figma_url ?? null,
    texts_url: row.texts_url ?? null,
    instagram_url: row.instagram_url ?? null,
    designer: row.designer ?? null,
    copywriter: row.copywriter ?? null,
    created_on: row.created_on ?? null,
    ready_at: row.ready_at ?? null,
    publish_on: row.publish_on ?? null,
    published_at: row.published_at ?? null,
    notes: row.notes ?? null,
    hidden: Boolean(row.is_hidden),
    archived: Boolean(row.is_archived)
  };
}

const CAROUSEL_TEXT_FIELDS = ["project", "cover_url", "preview_url", "dropbox_url", "figma_url", "texts_url", "instagram_url", "designer", "copywriter", "notes"] as const;
const CAROUSEL_DATE_FIELDS = ["ready_at", "publish_on", "published_at"] as const;

const CAROUSEL_FIELDS = {
  title: { type: "string", description: "Название" },
  status: { type: "string", description: "Статус: название из списка статусов карусели (см. site_overview)" },
  number: { type: "integer", description: "Номер карусели (уникальный в аккаунте)" },
  account: ACCOUNT,
  project: { type: "string" },
  slides_count: { type: "integer", description: "Сколько слайдов" },
  videos_count: { type: "integer", description: "Сколько видео" },
  flags: {
    type: "array",
    items: { type: "string" },
    description:
      "Плашки «чего ждём» — заменяют весь список. Готовые: " +
      CAROUSEL_FLAGS.map((item) => `${item.value} (${item.label})`).join(", ") +
      ". Или любой свой короткий текст до 60 знаков, например «ждём текст от Ксюши», «ждём материал от дизайнеров». Пустой список — снять все."
  },
  add_flags: { type: "array", items: { type: "string" }, description: "Добавить плашки к уже стоящим (готовые или свой текст)" },
  remove_flags: { type: "array", items: { type: "string" }, description: "Снять эти плашки (значение или текст плашки)" },
  cover_url: { type: "string" },
  preview_url: { type: "string" },
  dropbox_url: { type: "string" },
  figma_url: { type: "string" },
  texts_url: { type: "string", description: "Ссылка на тексты" },
  instagram_url: { type: "string", description: "Ссылка на пост в Instagram" },
  designer: { type: "string" },
  copywriter: { type: "string" },
  ready_at: DATE,
  publish_on: { type: "string", description: "Когда выложить, ГГГГ-ММ-ДД" },
  published_at: { type: "string", description: "Когда выложили, ГГГГ-ММ-ДД" },
  notes: { type: "string" },
  hidden: { type: "boolean", description: "Скрыть с сайта" },
  archived: { type: "boolean", description: "В архив (так карусель «удаляется»); false — вернуть из архива" }
};

async function carouselPatch(args: Args): Promise<CarouselPatch> {
  const patch: CarouselPatch = {};
  if (has(args, "title")) patch.title = text(args, "title");
  if (has(args, "number")) patch.number = Number(args.number);
  if (has(args, "account")) patch.project_key = account(args.account);
  if (has(args, "status")) patch.status_id = findStatus(await carouselStatuses(), args.status).id;
  if (has(args, "flags")) patch.flags = normalizeFlags(Array.isArray(args.flags) ? args.flags : []);
  if (has(args, "slides_count")) patch.slides_count = args.slides_count as number;
  if (has(args, "videos_count")) patch.videos_count = args.videos_count as number;
  if (has(args, "hidden")) patch.is_hidden = flag(args, "hidden");
  if (has(args, "archived")) patch.is_archived = flag(args, "archived");
  for (const key of CAROUSEL_TEXT_FIELDS) if (has(args, key)) patch[key] = text(args, key);
  for (const key of CAROUSEL_DATE_FIELDS) {
    if (!has(args, key)) continue;
    const value = text(args, key);
    patch[key] = value ? isoDay(value, key) : null;
  }
  return patch;
}

/* ---------- Bloggers and press ---------- */

const COLORS = ["gray", "blue", "green", "yellow", "orange", "red", "purple"];

const BLOGGER_FIELDS = {
  display_name: { type: "string", description: "Имя (обязательно для нового)" },
  username: { type: "string", description: "Ник в Instagram" },
  instagram_url: { type: "string" },
  avatar_url: { type: "string", description: "Ссылка на аватар" },
  followers: { type: "integer", description: "Подписчики" },
  price: { type: "string" },
  price_description: { type: "string" },
  status: { type: "string", description: "Статус переговоров, свободный текст" },
  status_color: { type: "string", enum: COLORS },
  material_type: { type: "string", enum: ["none", "script", "video"], description: "Что прислал: ничего, сценарий или видео" },
  material_url: { type: "string" },
  notes: { type: "string" }
};

const PRESS_FIELDS = {
  name: { type: "string", description: "Название издания (обязательно для нового)" },
  logo_url: { type: "string" },
  region: { type: "string" },
  languages: { type: "string" },
  founded_year: { type: "integer" },
  audience: { type: "integer", description: "Размер аудитории" },
  audience_type: { type: "string", enum: ["followers", "monthly_views", "email", "print"] },
  audience_note: { type: "string" },
  instagram_url: { type: "string" },
  website_url: { type: "string" },
  extra_url: { type: "string" },
  formats: { type: "string" },
  price: { type: "string" },
  price_note: { type: "string" },
  price_alt: { type: "string" },
  price_alt_note: { type: "string" },
  payment_terms: { type: "string" },
  offer_until: DATE,
  open_questions: { type: "string" },
  status: { type: "string" },
  status_color: { type: "string", enum: COLORS },
  notes: { type: "string" }
};

/** Existing row + the fields the agent sent, as the form the admin editor would send. */
async function mergedForm(table: "bloggers" | "media_outlets", fields: Record<string, unknown>, args: Args) {
  const id = text(args, "id");
  let existing: Record<string, unknown> = {};
  if (id) {
    const { data, error } = await db().from(table).select("*").eq("id", id).maybeSingle();
    if (error) throw new ToolError(error.message);
    if (!data) throw new ToolError("Запись не найдена");
    existing = data;
  }
  const values: Record<string, string> = id ? { id } : {};
  for (const key of Object.keys(fields)) {
    const value = has(args, key) ? args[key] : existing[key];
    if (value !== null && value !== undefined && value !== "") values[key] = String(value);
  }
  return form(values);
}

async function listTable(table: "bloggers" | "media_outlets", args: Args, nameKey: string) {
  const { data, error } = await db().from(table).select("*").order(nameKey);
  if (error) throw new ToolError(error.message);
  const search = text(args, "search").toLowerCase();
  const rows = (data ?? []).filter((row) => !search || JSON.stringify(row).toLowerCase().includes(search));
  return { total: rows.length, items: rows.slice(0, limitOf(args, 100)) };
}

/* ---------- The tools ---------- */

export const AGENT_TOOLS: AgentTool[] = [
  {
    name: "site_overview",
    title: "Обзор сайта",
    description:
      "Начни с этого. Сколько роликов, постов и каруселей в каждом аккаунте, какие есть статусы каруселей, проекты, зоны и категории, сегодняшняя дата и правила сайта.",
    readOnly: true,
    inputSchema: { type: "object", properties: {} },
    run: async () => {
      const supabase = db();
      const [{ data: cards }, { data: carousels }, statuses, catalogs] = await Promise.all([
        supabase.from("cards").select(CARD_COLUMNS),
        supabase.from("carousels").select("project_key, status_id, is_archived"),
        carouselStatuses(),
        getPlanMetadataCatalogs()
      ]);
      const counts: Record<string, Record<string, number>> = {};
      for (const row of (cards ?? []) as unknown as CardRow[]) {
        const key = `${ACCOUNT_NAME[(row.project_key || "main") as ProjectKey]} · ${FORMAT_NAME[formatOf(row) as Format] ?? formatOf(row)}`;
        counts[key] ??= {};
        const state = stateOf(row);
        counts[key][state] = (counts[key][state] ?? 0) + 1;
        if (row.published_at && state !== "trash") counts[key].published = (counts[key].published ?? 0) + 1;
      }
      return {
        today: toIsoDate(new Date()),
        site: "https://nobel-content.vercel.app",
        accounts: { LA: "основной аккаунт (main)", Mena: "аккаунт Mena" },
        formats: {
          reels: "Рилс — раздел «Рилс»",
          youtube: "YouTube — раздел «Рилс»",
          post: "«Карусель или пост» — раздел «Карусели», блок внизу «Карусели» (посты и карусели ленты)"
        },
        card_states: {
          ready: "Готов к публикации",
          trial: "Пробный режим (Рилс, YouTube и посты)",
          trash: "Корзина — так карточка «удаляется», её можно вернуть"
        },
        cards_count: counts,
        carousel_statuses: statuses.map((item) => item.title),
        carousels:
          "System Carousels — пронумерованные карусели вверху раздела «Карусели» (list_carousels, update_carousel). Статус только «Не готово» или «Готово» («Опубликовано» — когда вышла). Чего ждём — плашками: flags / add_flags / remove_flags, можно несколько, можно свой текст («ждём текст от Ксюши»). Пробный режим — плашка trial; «Опубликована» — статус «Опубликовано».",
        carousel_labels: CAROUSEL_FLAGS.map((item) => item.label),
        carousels_count: (carousels ?? []).length,
        catalogs,
        plan_rules:
          "План: для каждого аккаунта, по неделям месяца; дни — понедельник–пятница; в каждом дне основной (main) и один запасной (alt1); второй запасной (alt2) остался только в старых днях, новый туда не поставить. Ставить можно ролики (Рилс, YouTube), «Карусели» и System Carousels (их id в Плане — c:<uuid>, см. plan_candidates). Одно и то же — один раз в неделю.",
        deleting: "Удалять навсегда агент не может: ролики и посты — в корзину (set_card_state trash), карусели — в архив (update_carousel archived=true)."
      };
    }
  },

  /* ----- Reels / YouTube / posts ----- */
  {
    name: "list_cards",
    title: "Список роликов и постов",
    description: "Ролики (Рилс, YouTube) и посты/карусели из ленты. По умолчанию без корзины, новые сверху.",
    readOnly: true,
    inputSchema: {
      type: "object",
      properties: {
        account: { type: "string", enum: ["LA", "Mena", "all"], description: "По умолчанию оба" },
        format: { type: "string", enum: ["reels", "youtube", "post", "video", "all"], description: "video — Рилс и YouTube вместе" },
        state: { type: "string", enum: [...CARD_STATES, "active", "all"], description: "active (по умолчанию) — ролики в работе (готовые и пробные); creative — «Креативы», postponed — «Отложенные»" },
        published: { type: "boolean", description: "true — только выложенные, false — только невыложенные" },
        search: { type: "string", description: "Поиск по названию, проекту, зоне, заметке" },
        limit: { type: "integer", description: "Сколько показать, по умолчанию 50, максимум 300" }
      }
    },
    run: async (args) => {
      const acc = optionalAccount(args.account);
      let query = db().from("cards").select(CARD_COLUMNS).order("created_at", { ascending: false });
      if (acc) query = query.eq("project_key", acc);
      const { data, error } = await query;
      if (error) throw new ToolError(error.message);
      const format = text(args, "format") || "all";
      const state = text(args, "state") || "active";
      const search = text(args, "search").toLowerCase();
      const rows = ((data ?? []) as unknown as CardRow[]).filter((row) => {
        const rowFormat = formatOf(row);
        if (format === "video" ? rowFormat === "post" : format !== "all" && rowFormat !== format) return false;
        const rowState = stateOf(row);
        if (state === "active" ? rowState !== "ready" && rowState !== "trial" : state !== "all" && rowState !== state) return false;
        if (has(args, "published") && Boolean(row.published_at) !== flag(args, "published")) return false;
        if (search) {
          const hay = [row.title, row.project_name, row.room_zone, row.notes].join(" ").toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      });
      return { total: rows.length, cards: rows.slice(0, limitOf(args)).map(cardView) };
    }
  },
  {
    name: "get_card",
    title: "Карточка целиком",
    description: "Одна карточка (ролик или пост) со всеми полями и тем, на какие дни она стоит в Плане.",
    readOnly: true,
    inputSchema: { type: "object", properties: { id: ID }, required: ["id"] },
    run: async (args) => {
      const row = await loadCard(text(args, "id", true));
      return { ...cardView(row), in_plan: await planPlacements(row.id) };
    }
  },
  {
    name: "create_card",
    title: "Добавить ролик или пост",
    description: "Новая карточка. Нужны название и ссылка на Dropbox. Формат по умолчанию — Рилс, аккаунт — LA, статус — «Готов».",
    inputSchema: {
      type: "object",
      properties: { ...CARD_FIELDS, trial: { type: "boolean", description: "Сразу в «Пробный режим» (только Рилс и YouTube)" } },
      required: ["title", "dropbox_link"]
    },
    run: async (args) => {
      const format = text(args, "format") || "reels";
      const trial = flag(args, "trial");
      const title = text(args, "title", true);
      const link = text(args, "dropbox_link", true);
      expectOk(
        await upsertCardAction(
          form({
            title,
            link,
            project_key: account(args.account),
            type_id: await typeIdFor(format),
            status_id: await statusIdFor(trial ? TRIAL_STATUS_SLUG : READY_STATUS_SLUG),
            thumbnail_url: text(args, "cover_url"),
            ref_url: text(args, "ref_url"),
            project_name: text(args, "project"),
            room_zone: text(args, "room_zone"),
            notes: text(args, "notes"),
            published_at: publishedValue(args),
            ready_for_plan: has(args, "ready_for_plan") ? flag(args, "ready_for_plan") : true,
            is_pinned: flag(args, "pinned"),
            is_hidden: flag(args, "hidden")
          })
        )
      );
      return { ok: true, message: "Карточка добавлена", card: await findCreatedCard(title, link) };
    }
  },
  {
    name: "update_card",
    title: "Изменить ролик или пост",
    description:
      "Меняет только переданные поля, остальное остаётся как было. Смена формата на post переносит карточку в раздел «Карусели», на reels/youtube — обратно в «Рилс».",
    inputSchema: { type: "object", properties: { id: ID, ...CARD_FIELDS }, required: ["id"] },
    run: async (args) => {
      const row = await loadCard(text(args, "id", true));
      const format = has(args, "format") ? text(args, "format") : String(formatOf(row));
      const typeId = has(args, "format") ? await typeIdFor(format) : row.type_id;
      // Posts have no trial mode: a trial reel that becomes a post is set to «Готов».
      const statusId = row.status_id;
      const pick = (key: string, column: string) => (has(args, key) ? text(args, key) : ((row[column] as string | null) ?? ""));
      const pickFlag = (key: string, column: string) => (has(args, key) ? flag(args, key) : Boolean(row[column]));
      expectOk(
        await upsertCardAction(
          form({
            id: row.id,
            title: pick("title", "title"),
            link: pick("dropbox_link", "link"),
            project_key: has(args, "account") ? account(args.account) : (row.project_key as string) || "main",
            type_id: typeId,
            status_id: statusId,
            thumbnail_url: pick("cover_url", "thumbnail_url"),
            ref_url: pick("ref_url", "ref_url"),
            project_name: pick("project", "project_name"),
            room_zone: pick("room_zone", "room_zone"),
            notes: pick("notes", "notes"),
            subtitle: (row.subtitle as string | null) ?? "",
            aspect_ratio: String(row.aspect_ratio ?? "custom"),
            height_px: String(row.height_px ?? 320),
            crop_mode: String(row.crop_mode ?? "cover"),
            published_at: publishedValue(args),
            ready_for_plan: pickFlag("ready_for_plan", "ready_for_plan"),
            is_pinned: pickFlag("pinned", "is_pinned"),
            is_hidden: pickFlag("hidden", "is_hidden")
          })
        )
      );
      return { ok: true, message: "Сохранено", card: cardView(await loadCard(row.id)) };
    }
  },
  {
    name: "set_card_state",
    title: "Статус: Готов / Пробный / Корзина",
    description: "ready — «Готов к публикации», trial — «Пробный режим», creative — «Креативы», postponed — «Отложенные», trash — в корзину (это и есть удаление; вернуть — ready).",
    inputSchema: {
      type: "object",
      properties: { id: ID, state: { type: "string", enum: [...CARD_STATES] } },
      required: ["id", "state"]
    },
    run: async (args) => {
      const row = await loadCard(text(args, "id", true));
      const state = text(args, "state", true);
      if (!(CARD_STATES as readonly string[]).includes(state)) throw new ToolError("state: ready, trial, creative, postponed или trash");
      const result = expectOk(await setReelStateAction(row.id, state as ReelState));
      return { ok: true, message: result.message, card: cardView(await loadCard(row.id)) };
    }
  },
  {
    name: "set_card_published",
    title: "Отметка «Выложен»",
    description: "Ставит или снимает отметку «выложен». Дата по умолчанию — сегодня, можно указать свою.",
    inputSchema: {
      type: "object",
      properties: { id: ID, published: { type: "boolean" }, date: { type: "string", description: "ГГГГ-ММ-ДД, если выложили не сегодня" } },
      required: ["id", "published"]
    },
    run: async (args) => {
      const id = text(args, "id", true);
      const published = flag(args, "published");
      const date = text(args, "date");
      if (published && date) {
        const row = await loadCard(id);
        const tool = AGENT_TOOLS.find((item) => item.name === "update_card")!;
        await tool.run({ id: row.id, published_date: date });
      } else {
        expectOk(await setReelPublishedAction(id, published));
      }
      return { ok: true, message: published ? "Отмечено: выложен" : "Отметка снята", card: cardView(await loadCard(id)) };
    }
  },
  {
    name: "duplicate_card",
    title: "Копия карточки",
    description: "Делает копию карточки с названием «… — копия».",
    inputSchema: { type: "object", properties: { id: ID }, required: ["id"] },
    run: async (args) => {
      const row = await loadCard(text(args, "id", true));
      expectOk(await duplicateCardAction(form({ id: row.id })));
      return { ok: true, message: "Копия создана", card: await findCreatedCard(`${row.title} — копия`, String(row.link ?? "")) };
    }
  },

  /* ----- Plan ----- */
  {
    name: "get_plan",
    title: "План на месяц",
    description: "План аккаунта на месяц: недели, дни (пн–пт) с датами, основной ролик и один запасной в каждом дне (alt2 — второй запасной из старых дней).",
    readOnly: true,
    inputSchema: {
      type: "object",
      properties: { account: ACCOUNT, month: { type: "string", description: "ГГГГ-ММ, по умолчанию текущий месяц" } },
      required: ["account"]
    },
    run: async (args) => {
      const acc = account(args.account, null);
      const month = text(args, "month") || monthKeyOf(new Date());
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new ToolError("month: ГГГГ-ММ, например 2026-12");
      return { account: ACCOUNT_NAME[acc], month, weeks: await readPlanMonth(acc, month) };
    }
  },
  {
    name: "plan_candidates",
    title: "Что можно поставить в План",
    description:
      "Общий пул для Плана, как на сайте: Рилс и YouTube, «Карусели» (посты/карусели ленты) и System Carousels аккаунта, ещё не выложенные и не скрытые; сначала обычные, потом из корзины. У System Carousels id вида c:<uuid> — его и передавай в set_plan_slot. Видно, стоит ли уже в Плане.",
    readOnly: true,
    inputSchema: {
      type: "object",
      properties: {
        account: ACCOUNT,
        kind: { type: "string", enum: ["all", "reels", "posts", "system_carousels"], description: "reels — Рилс и YouTube, posts — «Карусели» ленты, system_carousels — System Carousels. По умолчанию all" },
        search: { type: "string" },
        limit: { type: "integer" }
      },
      required: ["account"]
    },
    run: async (args) => {
      const acc = account(args.account, null);
      const kind = text(args, "kind") || "all";
      if (!["all", "reels", "posts", "system_carousels"].includes(kind)) throw new ToolError("kind: all, reels, posts или system_carousels");
      const supabase = db();
      const search = text(args, "search").toLowerCase();
      const items: (PlanItem & { project: string | null; trash: boolean })[] = [];

      if (kind !== "system_carousels") {
        const { data, error } = await supabase.from("cards").select(CARD_COLUMNS).eq("project_key", acc).not("is_hidden", "is", true).order("created_at", { ascending: false });
        if (error) throw new ToolError(error.message);
        for (const row of (data ?? []) as unknown as CardRow[]) {
          const isPost = formatOf(row) === "post";
          if ((kind === "reels" && isPost) || (kind === "posts" && !isPost)) continue;
          if (row.published_at || (search && !row.title.toLowerCase().includes(search))) continue;
          items.push({ ...shortCard(row), project: (row.project_name as string | null) ?? null, trash: stateOf(row) === "trash" });
        }
      }
      if (kind === "all" || kind === "system_carousels") {
        const { data, error } = await supabase.from("carousels").select("*").eq("project_key", acc).not("is_hidden", "is", true).eq("is_archived", false).is("published_at", null).order("number");
        if (error) throw new ToolError(error.message);
        const statuses = await carouselStatuses();
        for (const row of (data ?? []) as Record<string, unknown>[]) {
          const title = String(row.title ?? "");
          if (search && !title.toLowerCase().includes(search) && !String(row.number).includes(search)) continue;
          items.push({ ...shortCarousel(row, statuses), project: (row.project as string | null) ?? null, trash: false });
        }
      }
      items.sort((a, b) => Number(a.trash) - Number(b.trash));
      const shown = items.slice(0, limitOf(args, 100));

      const cardIds = shown.filter((item) => !isCarouselItem(item.id)).map((item) => item.id);
      const carouselIds = shown.filter((item) => isCarouselItem(item.id)).map((item) => carouselUuid(item.id));
      const planned = new Set<string>();
      if (cardIds.length) {
        const { data } = await supabase.from("plan_entries").select("card_id").in("card_id", cardIds);
        for (const entry of data ?? []) planned.add(String(entry.card_id));
      }
      if (carouselIds.length) {
        const { data } = await supabase.from("plan_entries").select("carousel_id").in("carousel_id", carouselIds);
        for (const entry of (data ?? []) as { carousel_id: string }[]) planned.add(carouselItemId(entry.carousel_id));
      }
      return { total: items.length, cards: shown.map(({ trash: _trash, ...item }) => ({ ...item, already_in_plan: planned.has(item.id) })) };
    }
  },
  {
    name: "set_plan_slot",
    title: "Поставить в План",
    description:
      "Ставит на день (пн–пт) основным (main) или запасным (alt1): ролик или «Карусель» — card_id, System Carousel — carousel_id (или card_id вида c:<uuid> из plan_candidates). Если уже стоит в этой неделе, переедет сюда. Без id — освободить место.",
    inputSchema: {
      type: "object",
      properties: {
        account: ACCOUNT,
        date: DATE,
        position: POSITION,
        card_id: { type: "string", description: "id ролика или «Карусели»; для System Carousel можно c:<uuid>. Пусто — убрать из этого места" },
        carousel_id: { type: "string", description: "id System Carousel (из list_carousels)" }
      },
      required: ["account", "date"]
    },
    run: async (args) => {
      const acc = account(args.account, null);
      const slot = slotOf(acc, text(args, "date", true), args.position);
      const rawCarousel = text(args, "carousel_id");
      const rawCard = text(args, "card_id");
      const cardId = rawCarousel ? carouselItemId(rawCarousel.replace(/^c:/, "")) : rawCard || null;
      if (cardId && isCarouselItem(cardId)) {
        const { data, error } = await db().from("carousels").select("id, project_key, is_archived").eq("id", carouselUuid(cardId)).maybeSingle();
        if (error || !data) throw new ToolError("Карусель не найдена");
        if ((data.project_key || "main") !== acc) throw new ToolError(`Эта карусель из аккаунта ${ACCOUNT_NAME[(data.project_key || "main") as ProjectKey]}`);
        if (data.is_archived) throw new ToolError("Карусель в архиве — сначала верни её (update_carousel archived=false)");
      } else if (cardId) {
        const row = await loadCard(cardId);
        if ((row.project_key || "main") !== acc) throw new ToolError(`Этот ролик из аккаунта ${ACCOUNT_NAME[(row.project_key || "main") as ProjectKey]}`);
      }
      expectOk(await setPlanSlotAction(slot, cardId));
      return { ok: true, message: cardId ? "Поставлено в План" : "Место освобождено", week: (await readPlanMonth(acc, slot.month)).find((week) => week.week === slot.week) };
    }
  },
  {
    name: "move_plan_slot",
    title: "Переставить ролик в Плане",
    description: "Переносит ролик с одного места Плана на другое; если там уже был ролик, они меняются местами.",
    inputSchema: {
      type: "object",
      properties: { account: ACCOUNT, from_date: DATE, from_position: POSITION, to_date: DATE, to_position: POSITION },
      required: ["account", "from_date", "to_date"]
    },
    run: async (args) => {
      const acc = account(args.account, null);
      const from = slotOf(acc, text(args, "from_date", true), args.from_position, "from_date");
      const to = slotOf(acc, text(args, "to_date", true), args.to_position, "to_date");
      expectOk(await movePlanSlotAction(from, to));
      return { ok: true, message: "Переставлено", month: to.month, weeks: await readPlanMonth(acc, to.month) };
    }
  },
  {
    name: "clear_plan_week",
    title: "Очистить неделю Плана",
    description: "Убирает все ролики из недели Плана (сами ролики остаются на сайте). date — любой день этой недели.",
    inputSchema: { type: "object", properties: { account: ACCOUNT, date: DATE }, required: ["account", "date"] },
    run: async (args) => {
      const acc = account(args.account, null);
      const slot = slotOf(acc, text(args, "date", true), "main");
      expectOk(await clearPlanWeekAction({ account: acc, month: slot.month, week: slot.week }));
      return { ok: true, message: "Неделя очищена" };
    }
  },

  /* ----- Carousels ----- */
  {
    name: "list_carousels",
    title: "Список каруселей",
    description: "Карусели (раздел «Карусели», доска по статусам). По умолчанию без архива.",
    readOnly: true,
    inputSchema: {
      type: "object",
      properties: {
        account: { type: "string", enum: ["LA", "Mena", "all"] },
        status: { type: "string", description: "Название статуса" },
        search: { type: "string" },
        include_archived: { type: "boolean" },
        limit: { type: "integer" }
      }
    },
    run: async (args) => {
      const acc = optionalAccount(args.account);
      const statuses = await carouselStatuses();
      let query = db().from("carousels").select("*").order("number", { ascending: false });
      if (acc) query = query.eq("project_key", acc);
      const { data, error } = await query;
      if (error) throw new ToolError(error.message);
      const status = has(args, "status") && text(args, "status") ? findStatus(statuses, args.status) : null;
      const search = text(args, "search").toLowerCase();
      const rows = (data ?? []).filter(
        (row) =>
          (flag(args, "include_archived") || !row.is_archived) &&
          (!status || row.status_id === status.id) &&
          (!search || [row.title, row.project, row.notes, row.number].join(" ").toLowerCase().includes(search))
      );
      return { total: rows.length, carousels: rows.slice(0, limitOf(args)).map((row) => carouselView(row, statuses)) };
    }
  },
  {
    name: "get_carousel",
    title: "Карусель целиком",
    description: "Одна карусель по id или по номеру и аккаунту.",
    readOnly: true,
    inputSchema: { type: "object", properties: { id: ID, number: { type: "integer" }, account: ACCOUNT } },
    run: async (args) => {
      let query = db().from("carousels").select("*");
      if (text(args, "id")) query = query.eq("id", text(args, "id"));
      else if (has(args, "number")) query = query.eq("number", Number(args.number)).eq("project_key", account(args.account));
      else throw new ToolError("Нужен id или number");
      const { data, error } = await query.maybeSingle();
      if (error) throw new ToolError(error.message);
      if (!data) throw new ToolError("Карусель не найдена");
      return carouselView(data, await carouselStatuses());
    }
  },
  {
    name: "create_carousel",
    title: "Добавить карусель",
    description: "Новая карусель. Номер по умолчанию — следующий свободный в аккаунте, статус — первый в списке. Остальные поля можно сразу передать.",
    inputSchema: { type: "object", properties: CAROUSEL_FIELDS, required: ["title"] },
    run: async (args) => {
      const acc = account(args.account);
      const statuses = await carouselStatuses();
      const status = has(args, "status") && text(args, "status") ? findStatus(statuses, args.status) : statuses[0];
      if (!status) throw new ToolError("Нет ни одного статуса каруселей");
      let number = Number(args.number);
      if (!has(args, "number")) {
        const { data } = await db().from("carousels").select("number").eq("project_key", acc).order("number", { ascending: false }).limit(1);
        number = Number(data?.[0]?.number ?? 0) + 1;
      }
      const created = expectOk(await createCarouselAction({ project_key: acc, number, title: text(args, "title", true), status_id: status.id }));
      const rest = await carouselPatch({ ...args, title: undefined, number: undefined, account: undefined, status: undefined });
      let row = created.data;
      if (row && Object.keys(rest).length) row = expectOk(await updateCarouselAction(row.id, rest)).data;
      return { ok: true, message: "Карусель добавлена", carousel: row ? carouselView(row as unknown as Record<string, unknown>, statuses) : null };
    }
  },
  {
    name: "update_carousel",
    title: "Изменить карусель",
    description: "Меняет только переданные поля: статус («Не готово» / «Готово»), плашки (flags, add_flags, remove_flags), ссылки, даты и т. д. archived=true — в архив (так карусель «удаляется»).",
    inputSchema: { type: "object", properties: { id: ID, ...CAROUSEL_FIELDS }, required: ["id"] },
    run: async (args) => {
      const patch = await carouselPatch(args);
      if (Array.isArray(args.add_flags) || Array.isArray(args.remove_flags)) {
        const { data: row } = await db().from("carousels").select("flags").eq("id", text(args, "id", true)).maybeSingle();
        if (!row) throw new ToolError("Карусель не найдена");
        const current = normalizeFlags(patch.flags ?? row.flags ?? []);
        const removed = new Set(normalizeFlags(Array.isArray(args.remove_flags) ? args.remove_flags : []).map((flag) => flag.toLowerCase()));
        patch.flags = normalizeFlags([...current.filter((flag) => !removed.has(flag.toLowerCase())), ...(Array.isArray(args.add_flags) ? args.add_flags : [])]);
      }
      if (!Object.keys(patch).length) throw new ToolError("Нечего менять: передай хотя бы одно поле");
      const result = expectOk(await updateCarouselAction(text(args, "id", true), patch));
      return { ok: true, message: result.message, carousel: result.data ? carouselView(result.data as unknown as Record<string, unknown>, await carouselStatuses()) : null };
    }
  },
  {
    name: "save_carousel_status",
    title: "Статус каруселей: добавить или переименовать",
    description: "Добавляет новый статус на доску каруселей или меняет название и цвет существующего (по id).",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string", description: "id или нынешнее название статуса, если меняем существующий" }, title: { type: "string", description: "Новое название" }, color: { type: "string", description: "#RRGGBB" } },
      required: ["title"]
    },
    run: async (args) => {
      const existing = text(args, "id") ? findStatus(await carouselStatuses(), args.id) : null;
      expectOk(await saveCarouselStatusAction({ id: existing?.id, title: text(args, "title", true), color: text(args, "color") || existing?.color || "#94a3b8" }));
      return { ok: true, message: "Статус сохранён", statuses: (await carouselStatuses()).map((item) => ({ id: item.id, title: item.title, color: item.color })) };
    }
  },

  {
    name: "remove_carousel_status",
    title: "Статус каруселей: убрать пустой",
    description: "Убирает статус из списка, только если в нём нет ни одной карусели (сначала перенеси их). Нужные сайту статусы (первый, «Готово», «Опубликовано») убрать нельзя — только переименовать.",
    inputSchema: { type: "object", properties: { status: { type: "string", description: "Название или id статуса" } }, required: ["status"] },
    run: async (args) => {
      const status = findStatus(await carouselStatuses(), args.status);
      expectOk(await deleteCarouselStatusAction(status.id));
      return { ok: true, message: `Статус «${status.title}» убран`, statuses: (await carouselStatuses()).map((item) => item.title) };
    }
  },

  /* ----- Bloggers, press, catalogs ----- */
  {
    name: "list_bloggers",
    title: "Блогеры",
    description: "Список блогеров со всеми полями.",
    readOnly: true,
    inputSchema: { type: "object", properties: { search: { type: "string" }, limit: { type: "integer" } } },
    run: (args) => listTable("bloggers", args, "display_name")
  },
  {
    name: "save_blogger",
    title: "Добавить или изменить блогера",
    description: "Без id — новый блогер (нужно display_name). С id — меняются только переданные поля.",
    inputSchema: { type: "object", properties: { id: { type: "string", description: "id блогера, если меняем" }, ...BLOGGER_FIELDS } },
    run: async (args) => {
      expectOk(await upsertBloggerAction(await mergedForm("bloggers", BLOGGER_FIELDS, args)));
      return { ok: true, message: "Блогер сохранён" };
    }
  },
  {
    name: "list_press",
    title: "Пресса",
    description: "Список изданий (раздел «Пресса») со всеми полями.",
    readOnly: true,
    inputSchema: { type: "object", properties: { search: { type: "string" }, limit: { type: "integer" } } },
    run: (args) => listTable("media_outlets", args, "name")
  },
  {
    name: "save_press_outlet",
    title: "Добавить или изменить издание",
    description: "Без id — новое издание (нужно name). С id — меняются только переданные поля.",
    inputSchema: { type: "object", properties: { id: { type: "string", description: "id издания, если меняем" }, ...PRESS_FIELDS } },
    run: async (args) => {
      expectOk(await upsertMediaOutletAction(await mergedForm("media_outlets", PRESS_FIELDS, args)));
      return { ok: true, message: "Издание сохранено" };
    }
  },
  {
    name: "add_catalog_item",
    title: "Проекты, зоны, категории",
    description: "Добавляет пункт в список проектов, зон/комнат или категорий; с rename_from — переименовывает существующий.",
    inputSchema: {
      type: "object",
      properties: {
        list: { type: "string", enum: ["projects", "rooms", "categories"] },
        value: { type: "string", description: "Новое название" },
        rename_from: { type: "string", description: "Старое название, если переименовываем" }
      },
      required: ["list", "value"]
    },
    run: async (args) => {
      const result = expectOk(
        await upsertPlanMetadataCatalogItemAction(form({ kind: text(args, "list", true), value: text(args, "value", true), previous_value: text(args, "rename_from") }))
      );
      return { ok: true, message: result.message, catalogs: await getPlanMetadataCatalogs() };
    }
  }
];

export function findTool(name: string) {
  return AGENT_TOOLS.find((tool) => tool.name === name) ?? null;
}

/** Runs a tool and writes one line to the server log (Vercel → Logs), so every change by an agent can be traced. */
export async function callTool(agent: string, name: string, args: Args) {
  const tool = findTool(name);
  if (!tool) throw new ToolError(`Нет команды «${name}»`);
  const started = Date.now();
  try {
    const result = await tool.run(args ?? {});
    if (!tool.readOnly) console.info("[agent]", JSON.stringify({ agent, tool: name, args, ok: true, ms: Date.now() - started }));
    return result;
  } catch (error) {
    console.warn("[agent]", JSON.stringify({ agent, tool: name, args, ok: false, error: error instanceof Error ? error.message : String(error) }));
    throw error;
  }
}
