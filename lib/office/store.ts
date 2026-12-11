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

/** The files the scene reads, by the same paths as in the team folder. */
export const OFFICE_FILES = ["office/status.json", "office/stats.json", "pinterest-team/data/pins_log.csv"] as const;
export type OfficeFile = (typeof OFFICE_FILES)[number];
export type OfficeState = { files: Partial<Record<OfficeFile, string>>; updated_at: string | null; agent?: string };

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
  return { files: value.files ?? {}, updated_at: value.updated_at ?? data?.updated_at ?? null, agent: value.agent };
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
  if (!Object.keys(changed).length) throw new Error(`Нет файлов. Ожидаю: ${OFFICE_FILES.join(", ")}`);

  const { data: current } = await supabase.from("ui_preferences").select("id, value").eq("key", OFFICE_KEY).maybeSingle();
  const previous = ((current?.value ?? {}) as Partial<OfficeState>).files ?? {};
  const value: OfficeState = { files: { ...previous, ...changed }, updated_at: new Date().toISOString(), agent };
  const { error } = current
    ? await supabase.from("ui_preferences").update({ value, updated_at: value.updated_at }).eq("id", current.id)
    : await supabase.from("ui_preferences").insert({ key: OFFICE_KEY, value });
  if (error) throw new Error(error.message);
  return { saved: Object.keys(changed), updated_at: value.updated_at };
}
