"use server";

import { canEdit } from "@/lib/supabase/access";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { removeAllCardShots } from "@/lib/card-shots.server";
import { prepareStoredCovers } from "@/lib/cover-store.server";
import { CAROUSEL_SLUG, carouselShelf, formatCarouselNumber, normalizeFlags, withShelf, type CarouselShelf } from "@/lib/carousels";
import { createSupabaseServiceClient, hasSupabase } from "@/lib/supabase/server";
import { ARCHIVE_STATUS_SLUG, CarouselRow, CarouselStatusRow, ProjectKey } from "@/lib/types";
import { slugify } from "@/lib/utils";

type ActionResult<T = undefined> = { ok: true; message: string; data?: T } | { ok: false; message: string };

function fail(message: string): { ok: false; message: string } {
  return { ok: false, message };
}

// Every change needs a signed-in user; the write itself goes through the service client, as in the other sections.
type Writer = NonNullable<ReturnType<typeof createSupabaseServiceClient>>;

async function getWriter(): Promise<{ error: string; supabase?: undefined } | { error?: undefined; supabase: Writer }> {
  if (!hasSupabase()) return { error: "Supabase не настроен: в локальном просмотре изменения не сохраняются" };

  if (!(await canEdit())) return { error: "Нужно войти" };

  const supabase = createSupabaseServiceClient();
  if (!supabase) return { error: "Нет ключа SUPABASE_SERVICE_ROLE_KEY" };
  return { supabase };
}

function refresh() {
  revalidatePath("/carousels");
  revalidatePath("/admin/carousels");
}

/* ---------- Field parsing ---------- */

export type CarouselPatch = Partial<
  Pick<
    CarouselRow,
    | "number"
    | "title"
    | "project"
    | "project_key"
    | "cover_url"
    | "preview_url"
    | "slides_count"
    | "videos_count"
    | "status_id"
    | "flags"
    | "dropbox_url"
    | "figma_url"
    | "texts_url"
    | "instagram_url"
    | "designer"
    | "copywriter"
    | "created_on"
    | "ready_at"
    | "publish_on"
    | "published_at"
    | "notes"
    | "is_hidden"
    | "is_archived"
  >
>;

const TEXT_FIELDS = [
  "project",
  "cover_url",
  "preview_url",
  "dropbox_url",
  "figma_url",
  "texts_url",
  "instagram_url",
  "designer",
  "copywriter",
  "notes"
] as const;
const DATE_FIELDS = ["ready_at", "publish_on", "published_at"] as const;
const COUNT_FIELDS = ["slides_count", "videos_count"] as const;

function cleanText(value: unknown) {
  const text = String(value ?? "").trim();
  return text || null;
}

function cleanDate(value: unknown) {
  const text = String(value ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null;
}

function cleanCount(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  const number = Math.trunc(Number(value));
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function cleanPatch(patch: CarouselPatch): { error: string; values?: undefined } | { error?: undefined; values: Record<string, unknown> } {
  const result: Record<string, unknown> = {};

  if ("title" in patch) {
    const title = cleanText(patch.title);
    if (!title) return { error: "Укажи название" };
    result.title = title;
  }
  if ("number" in patch) {
    const number = Math.trunc(Number(patch.number));
    if (!Number.isFinite(number) || number <= 0) return { error: "Номер должен быть больше нуля" };
    result.number = number;
  }
  if ("project_key" in patch) result.project_key = patch.project_key === "mena" ? "mena" : "main";
  if ("status_id" in patch) {
    if (!patch.status_id) return { error: "Выбери статус" };
    result.status_id = patch.status_id;
  }
  if ("flags" in patch) result.flags = normalizeFlags(patch.flags);
  if ("created_on" in patch) {
    const createdOn = cleanDate(patch.created_on);
    if (createdOn) result.created_on = createdOn;
  }
  if ("is_hidden" in patch) result.is_hidden = Boolean(patch.is_hidden);
  if ("is_archived" in patch) result.is_archived = Boolean(patch.is_archived);

  for (const key of TEXT_FIELDS) if (key in patch) result[key] = cleanText(patch[key]);
  for (const key of DATE_FIELDS) if (key in patch) result[key] = cleanDate(patch[key]);
  for (const key of COUNT_FIELDS) if (key in patch) result[key] = cleanCount(patch[key]);

  return { values: result };
}

function duplicateNumberMessage(message: string) {
  return /duplicate key|unique/i.test(message) ? "Карусель с таким номером уже есть" : message;
}

async function loadStatus(supabase: Writer, id: string) {
  const { data } = await supabase.from("carousel_statuses").select("*").eq("id", id).maybeSingle();
  return data as CarouselStatusRow | null;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

/* ---------- Carousels ---------- */

export async function createCarouselAction(input: {
  project_key: ProjectKey;
  number: number;
  title: string;
  status_id: string;
}): Promise<ActionResult<CarouselRow>> {
  const writer = await getWriter();
  if (!writer.supabase) return fail(writer.error);
  const { supabase } = writer;

  const parsed = cleanPatch({ number: input.number, title: input.title, status_id: input.status_id, project_key: input.project_key });
  if (!parsed.values) return fail(parsed.error);

  const status = await loadStatus(supabase, input.status_id);
  if (!status) return fail("Статус не найден");

  const values: Record<string, unknown> = { ...parsed.values, status_changed_at: new Date().toISOString() };
  if (status.slug === CAROUSEL_SLUG.ready) values.ready_at = today();
  if (status.slug === CAROUSEL_SLUG.published) values.published_at = today();

  const { data, error } = await supabase.from("carousels").insert(values).select("*").single();
  if (error) return fail(duplicateNumberMessage(error.message));

  await supabase.from("carousel_status_events").insert({ carousel_id: data.id, status_id: status.id, status_title: status.title });

  refresh();
  return { ok: true, message: "Карусель добавлена", data: data as CarouselRow };
}

export async function updateCarouselAction(id: string, patch: CarouselPatch): Promise<ActionResult<CarouselRow>> {
  const writer = await getWriter();
  if (!writer.supabase) return fail(writer.error);
  const { supabase } = writer;
  if (!id) return fail("Не найдена карусель");

  const parsed = cleanPatch(patch);
  if (!parsed.values) return fail(parsed.error);
  const values = parsed.values;

  const { data: existing, error: loadError } = await supabase
    .from("carousels")
    .select("status_id, ready_at, published_at, flags")
    .eq("id", id)
    .maybeSingle();
  if (loadError) return fail(loadError.message);
  if (!existing) return fail("Карусель не найдена");

  // New labels keep the hidden mark of «Креативы» / «Отложенные» the carousel already has.
  if (Array.isArray(values.flags)) {
    const flags = values.flags as string[];
    values.flags = withShelf(flags, carouselShelf({ flags }) ?? carouselShelf({ flags: normalizeFlags(existing.flags) }));
  }

  let newStatus: CarouselStatusRow | null = null;
  if (values.status_id && values.status_id !== existing.status_id) {
    newStatus = await loadStatus(supabase, String(values.status_id));
    if (!newStatus) return fail("Статус не найден");

    values.status_changed_at = new Date().toISOString();
    if (newStatus.slug === CAROUSEL_SLUG.ready && !existing.ready_at && !("ready_at" in patch)) values.ready_at = today();
    if (newStatus.slug === CAROUSEL_SLUG.published && !existing.published_at && !("published_at" in patch)) values.published_at = today();
  }

  const { data, error } = await supabase.from("carousels").update(values).eq("id", id).select("*").single();
  if (error) return fail(duplicateNumberMessage(error.message));

  // A Dropbox cover or preview is compressed and saved to Supabase right away, after the answer is sent.
  for (const key of ["cover_url", "preview_url"] as const) {
    const link = values[key];
    if (typeof link === "string" && link) after(() => prepareStoredCovers(link));
  }

  if (newStatus) {
    await supabase.from("carousel_status_events").insert({ carousel_id: id, status_id: newStatus.id, status_title: newStatus.title });
  }

  refresh();
  return { ok: true, message: newStatus ? `Статус: ${newStatus.title}` : "Сохранено", data: data as CarouselRow };
}

export async function deleteCarouselAction(id: string): Promise<ActionResult> {
  const writer = await getWriter();
  if (!writer.supabase) return fail(writer.error);

  const { error } = await writer.supabase.from("carousels").delete().eq("id", id);
  if (error) return fail(error.message);
  after(() => removeAllCardShots("carousel", id));

  refresh();
  return { ok: true, message: "Карусель удалена" };
}

// Creates a feed card (type Carousel) with the same cover and link, so a ready carousel is not typed in twice.
export async function sendCarouselToFeedAction(id: string): Promise<ActionResult<{ feed_card_id: string }>> {
  const writer = await getWriter();
  if (!writer.supabase) return fail(writer.error);
  const { supabase } = writer;

  const { data: carousel } = await supabase.from("carousels").select("*").eq("id", id).maybeSingle();
  if (!carousel) return fail("Карусель не найдена");
  const row = carousel as CarouselRow;

  if (row.feed_card_id) {
    const { data: existingCard } = await supabase.from("cards").select("id").eq("id", row.feed_card_id).maybeSingle();
    if (existingCard) return fail("Эта карусель уже есть в ленте");
  }

  const link = row.instagram_url || row.dropbox_url || row.figma_url;
  if (!link) return fail("Сначала вставь ссылку: Dropbox, Figma или Instagram");

  const { data: type } = await supabase.from("card_types").select("id, default_height_px").eq("slug", "carousel").maybeSingle();
  if (!type) return fail("В ленте нет типа Carousel");

  const { data: statuses } = await supabase
    .from("statuses")
    .select("id, slug")
    .eq("is_active", true)
    .neq("slug", ARCHIVE_STATUS_SLUG)
    .order("sort_order");
  const status = statuses?.find((item) => item.slug === "done") ?? statuses?.[0];
  if (!status) return fail("В ленте нет активных статусов");

  const { data: last } = await supabase
    .from("cards")
    .select("sort_order")
    .eq("status_id", status.id)
    .eq("project_key", row.project_key)
    .order("sort_order", { ascending: false })
    .limit(1);

  const { data: card, error } = await supabase
    .from("cards")
    .insert({
      title: `${formatCarouselNumber(row.number)} ${row.title}`,
      project_key: row.project_key,
      type_id: type.id,
      status_id: status.id,
      link,
      thumbnail_url: row.cover_url,
      aspect_ratio: "4:5",
      height_px: type.default_height_px || 360,
      crop_mode: "cover",
      project_name: row.project,
      sort_order: ((last?.[0]?.sort_order as number | undefined) ?? 0) + 1
    })
    .select("id")
    .single();
  if (error) return fail(error.message);

  await supabase.from("carousels").update({ feed_card_id: card.id }).eq("id", id);

  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/canvas");
  refresh();
  return { ok: true, message: "Карточка создана в ленте", data: { feed_card_id: card.id } };
}

/* ---------- Statuses ---------- */

export async function saveCarouselStatusAction(input: { id?: string; title: string; color: string }): Promise<ActionResult> {
  const writer = await getWriter();
  if (!writer.supabase) return fail(writer.error);
  const { supabase } = writer;

  const title = input.title.trim();
  if (!title) return fail("Укажи название статуса");
  const color = /^#[0-9a-f]{6}$/i.test(input.color) ? input.color : "#94a3b8";

  if (input.id) {
    const { error } = await supabase.from("carousel_statuses").update({ title, color }).eq("id", input.id);
    if (error) return fail(error.message);
  } else {
    const { data: last } = await supabase.from("carousel_statuses").select("sort_order").order("sort_order", { ascending: false }).limit(1);
    const baseSlug = slugify(title) || "status";
    const slug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;
    const { error } = await supabase
      .from("carousel_statuses")
      .insert({ title, color, slug, sort_order: ((last?.[0]?.sort_order as number | undefined) ?? 0) + 1 });
    if (error) return fail(error.message);
  }

  refresh();
  return { ok: true, message: "Статус сохранён" };
}

export async function moveCarouselStatusAction(id: string, direction: -1 | 1): Promise<ActionResult> {
  const writer = await getWriter();
  if (!writer.supabase) return fail(writer.error);
  const { supabase } = writer;

  const { data } = await supabase.from("carousel_statuses").select("id, sort_order").order("sort_order");
  const list = (data ?? []) as Array<{ id: string; sort_order: number }>;
  const index = list.findIndex((item) => item.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= list.length) return { ok: true, message: "" };

  [list[index], list[target]] = [list[target], list[index]];
  for (const [position, item] of list.entries()) {
    if (item.sort_order !== position + 1) {
      const { error } = await supabase.from("carousel_statuses").update({ sort_order: position + 1 }).eq("id", item.id);
      if (error) return fail(error.message);
    }
  }

  refresh();
  return { ok: true, message: "Порядок сохранён" };
}

export async function deleteCarouselStatusAction(id: string): Promise<ActionResult> {
  const writer = await getWriter();
  if (!writer.supabase) return fail(writer.error);
  const { supabase } = writer;

  const { data: status } = await supabase.from("carousel_statuses").select("slug").eq("id", id).maybeSingle();
  if (!status) return fail("Статус не найден");
  if (Object.values(CAROUSEL_SLUG).includes(status.slug)) return fail("Этот статус нужен сайту: его можно переименовать, но не удалить");

  const { count } = await supabase.from("carousels").select("id", { count: "exact", head: true }).eq("status_id", id);
  if (count) return fail(`В этом статусе ${count} карусел(ей): сначала перенеси их`);

  const { error } = await supabase.from("carousel_statuses").delete().eq("id", id);
  if (error) return fail(error.message);

  refresh();
  return { ok: true, message: "Статус удалён" };
}

/**
 * «Опубликована» and «Пробный режим» from the opened carousel. By the owner's choice, like the same
 * marks on reels, they work without signing in, so this touches only the status (Готово ↔ Опубликовано)
 * and the «trial» label.
 */
export async function setCarouselMarksAction(id: string, change: { published?: boolean; trial?: boolean; shelf?: CarouselShelf | null }): Promise<ActionResult<CarouselRow>> {
  if (!hasSupabase()) return fail("Supabase не настроен: в локальном просмотре изменение не сохраняется");
  const supabase = createSupabaseServiceClient();
  if (!supabase) return fail("Нет ключа SUPABASE_SERVICE_ROLE_KEY");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("Карусель не найдена");

  const { data: existing } = await supabase.from("carousels").select("status_id, flags, published_at, ready_at, is_archived").eq("id", id).maybeSingle();
  if (!existing) return fail("Карусель не найдена");
  if (existing.is_archived) return fail("Карусель в архиве");

  const values: Record<string, unknown> = {};
  let newStatus: CarouselStatusRow | null = null;

  if (typeof change.published === "boolean") {
    const { data: statuses } = await supabase.from("carousel_statuses").select("*");
    const target = (statuses as CarouselStatusRow[] | null)?.find((status) => status.slug === (change.published ? CAROUSEL_SLUG.published : CAROUSEL_SLUG.ready));
    if (!target) return fail(change.published ? "Нет статуса «Опубликовано»" : "Нет статуса «Готово»");
    if (target.id !== existing.status_id) {
      newStatus = target;
      values.status_id = target.id;
      values.status_changed_at = new Date().toISOString();
    }
    values.published_at = change.published ? today() : null;
    if (!change.published && !existing.ready_at) values.ready_at = today();
  }

  if (typeof change.trial === "boolean") {
    const flags = normalizeFlags(existing.flags).filter((flag) => flag !== "trial");
    values.flags = normalizeFlags(change.trial ? ["trial", ...flags] : flags);
  }

  // «Креативы» / «Отложенные» and back to work: only the hidden mark among the labels changes.
  if (change.shelf !== undefined) {
    if (change.shelf !== null && change.shelf !== "creative" && change.shelf !== "postponed") return fail("Так перенести нельзя");
    values.flags = withShelf((values.flags as string[] | undefined) ?? normalizeFlags(existing.flags), change.shelf);
  }

  if (!Object.keys(values).length) return fail("Нечего менять");
  const { data, error } = await supabase.from("carousels").update(values).eq("id", id).select("*").single();
  if (error) return fail(error.message);
  if (newStatus) await supabase.from("carousel_status_events").insert({ carousel_id: id, status_id: newStatus.id, status_title: newStatus.title });

  refresh();
  const message =
    change.shelf !== undefined
      ? change.shelf
        ? `Перенесено в «${change.shelf === "creative" ? "Креативы" : "Отложенные"}»`
        : "Вернули в работу"
      : typeof change.published === "boolean"
      ? change.published
        ? "Отмечено: опубликована"
        : "Отметка снята"
      : change.trial
        ? "Теперь в «Пробном режиме»"
        : "Убрано из пробного режима";
  return { ok: true, message, data: data as CarouselRow };
}
