import { createHash, timingSafeEqual } from "node:crypto";
import { agentKeys } from "@/lib/agent/keys";
import { createSupabaseServiceClient } from "@/lib/supabase/server";

/*
  «Офис Pinterest»: live 3D office of the Pinterest agent team (office/scene.html).
  The team on the office computer pushes its files here (POST /api/office/push, agent key),
  the secret page /office/<token> reads them (GET /api/office/state?t=<token>).
  Data lives in ui_preferences under one key, so no new table is needed.
*/

export const OFFICE_KEY = "office_live";
/** Small JPEG previews of the team's pins, by file path from status.json drafts / pins_log.csv. Kept apart so the polled state stays small. */
export const OFFICE_THUMBS_KEY = "office_thumbs";
const MAX_THUMBS = 80;
const MAX_THUMB_BYTES = 200_000;

/** The files the scene reads, by the same paths as in the team folder. */
export const OFFICE_FILES = ["office/status.json", "office/stats.json", "pinterest-team/data/pins_log.csv"] as const;
export type OfficeFile = (typeof OFFICE_FILES)[number];
export type OfficeState = { files: Partial<Record<OfficeFile, string>>; updated_at: string | null; agent?: string; thumbs?: string[]; thumbs_updated?: string | null };
type ThumbStore = { thumbs: Record<string, string>; updated_at: string };

const MAX_FILE_BYTES = 400_000;

/**
  Secret part of the page link. OFFICE_VIEW_TOKEN in Vercel if set,
  otherwise derived from the first agent key, so it changes when that key changes.
*/
export function officeToken(): string | null {
  const own = (process.env.OFFICE_VIEW_TOKEN || "").trim();
  if (own.length >= 16) return own;
  const first = agentKeys()[0];
  if (!first) return null;
  return createHash("sha256").update(`nobel-office:${first.key}`).digest("base64url").slice(0, 28);
}

export function isOfficeToken(given: string | null | undefined) {
  const token = officeToken();
  if (!token || !given) return false;
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(token).digest();
  return timingSafeEqual(a, b);
}

export async function readOfficeState(): Promise<OfficeState> {
  const supabase = createSupabaseServiceClient();
  if (!supabase) return { files: {}, updated_at: null };
  const { data, error } = await supabase.from("ui_preferences").select("value, updated_at").eq("key", OFFICE_KEY).maybeSingle();
  if (error) throw new Error(error.message);
  const value = (data?.value ?? {}) as Partial<OfficeState>;
  const { data: t } = await supabase.from("ui_preferences").select("value").eq("key", OFFICE_THUMBS_KEY).maybeSingle();
  const thumbs = (t?.value ?? null) as ThumbStore | null;
  return {
    files: value.files ?? {},
    updated_at: value.updated_at ?? data?.updated_at ?? null,
    agent: value.agent,
    thumbs: Object.keys(thumbs?.thumbs ?? {}),
    thumbs_updated: thumbs?.updated_at ?? null
  };
}

/** One preview as bytes, or null. */
export async function readOfficeThumb(file: string): Promise<{ type: string; bytes: Buffer } | null> {
  const supabase = createSupabaseServiceClient();
  if (!supabase) return null;
  const { data } = await supabase.from("ui_preferences").select("value").eq("key", OFFICE_THUMBS_KEY).maybeSingle();
  const url = ((data?.value ?? {}) as Partial<ThumbStore>).thumbs?.[file];
  const match = url?.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  return match ? { type: match[1], bytes: Buffer.from(match[2], "base64") } : null;
}

function cleanThumbs(raw: unknown) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("thumbs: нужен объект {путь: data:image/jpeg;base64,...}");
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length > MAX_THUMBS) throw new Error(`thumbs: не больше ${MAX_THUMBS} превью`);
  const out: Record<string, string> = {};
  for (const [file, url] of entries) {
    if (!file || file.length > 300 || typeof url !== "string") continue;
    if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url)) throw new Error(`thumbs: «${file}» не картинка data:image`);
    if (url.length > MAX_THUMB_BYTES) throw new Error(`thumbs: «${file}» больше ${MAX_THUMB_BYTES / 1000} КБ, сожми превью`);
    out[file] = url;
  }
  return out;
}

/** Accepts files as text or as JSON values; files not sent keep their last version. */
export async function writeOfficeState(agent: string, input: Record<string, unknown>) {
  const supabase = createSupabaseServiceClient();
  if (!supabase) throw new Error("База не настроена на сервере (нет SUPABASE_SERVICE_ROLE_KEY)");

  const incoming = (input.files && typeof input.files === "object" ? input.files : input) as Record<string, unknown>;
  const changed: Partial<Record<OfficeFile, string>> = {};
  for (const path of OFFICE_FILES) {
    const short = path.split("/").pop() as string;
    const raw = incoming[path] ?? incoming[short];
    if (raw === undefined || raw === null) continue;
    const text = typeof raw === "string" ? raw : JSON.stringify(raw);
    if (Buffer.byteLength(text) > MAX_FILE_BYTES) throw new Error(`${short} больше ${MAX_FILE_BYTES / 1000} КБ`);
    if (path.endsWith(".json")) JSON.parse(text); // reject broken JSON before it reaches the page
    changed[path] = text;
  }
  const hasThumbs = input.thumbs !== undefined && input.thumbs !== null;
  if (!Object.keys(changed).length && !hasThumbs) throw new Error(`Нет файлов. Ожидаю: ${OFFICE_FILES.join(", ")} и/или thumbs`);

  let thumbCount: number | undefined;
  if (hasThumbs) {
    // The sender always sends the full current set, so it replaces the old one (old pins drop out).
    const thumbs = cleanThumbs(input.thumbs);
    thumbCount = Object.keys(thumbs).length;
    const stored: ThumbStore = { thumbs, updated_at: new Date().toISOString() };
    const { data: cur } = await supabase.from("ui_preferences").select("id").eq("key", OFFICE_THUMBS_KEY).maybeSingle();
    const { error } = cur
      ? await supabase.from("ui_preferences").update({ value: stored, updated_at: stored.updated_at }).eq("id", cur.id)
      : await supabase.from("ui_preferences").insert({ key: OFFICE_THUMBS_KEY, value: stored });
    if (error) throw new Error(error.message);
  }
  if (!Object.keys(changed).length) return { saved: [] as string[], thumbs: thumbCount, updated_at: new Date().toISOString() };

  const { data: current } = await supabase.from("ui_preferences").select("id, value").eq("key", OFFICE_KEY).maybeSingle();
  const previous = ((current?.value ?? {}) as Partial<OfficeState>).files ?? {};
  const value: OfficeState = { files: { ...previous, ...changed }, updated_at: new Date().toISOString(), agent };
  const { error } = current
    ? await supabase.from("ui_preferences").update({ value, updated_at: value.updated_at }).eq("id", current.id)
    : await supabase.from("ui_preferences").insert({ key: OFFICE_KEY, value });
  if (error) throw new Error(error.message);
  return { saved: Object.keys(changed), thumbs: thumbCount, updated_at: value.updated_at };
}
