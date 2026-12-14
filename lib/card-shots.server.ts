import "server-only";
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { MAX_CARD_SHOTS, type CardShot, type CardShotKind } from "@/lib/card-shots";
import { createSupabaseServiceClient } from "@/lib/supabase/server";

/**
 * Statistics screenshots live in a private Storage bucket: <kind>/<card id>/<time>-<random>.webp.
 * The folder is the list, so no table is needed. Phones get the pictures from our own site (/api/card-shots/…).
 */
const BUCKET = "card-shots";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const NAME = /^\d{13}-[0-9a-f]{16}\.webp$/;

export const isShotKind = (value: unknown): value is CardShotKind => value === "card" || value === "carousel";
export const isShotCardId = (value: unknown): value is string => typeof value === "string" && UUID.test(value);
export const isShotName = (value: unknown): value is string => typeof value === "string" && NAME.test(value);

const folder = (kind: CardShotKind, id: string) => `${kind}/${id.toLowerCase()}`;

function toShot(kind: CardShotKind, id: string, name: string): CardShot {
  const url = `/api/card-shots/${folder(kind, id)}/${name}`;
  return { name, added_at: new Date(Number(name.slice(0, 13))).toISOString(), url, small: `${url}?small=1` };
}

function storage() {
  const supabase = createSupabaseServiceClient();
  if (!supabase) throw new Error("Нет ключа SUPABASE_SERVICE_ROLE_KEY");
  return supabase;
}

const bucketMissing = (error: { message?: string } | null) => /bucket not found/i.test(error?.message || "");

/** Oldest first. */
export async function listCardShots(kind: CardShotKind, id: string): Promise<CardShot[]> {
  const { data, error } = await storage().storage.from(BUCKET).list(folder(kind, id), { limit: 100, sortBy: { column: "name", order: "asc" } });
  if (bucketMissing(error)) return [];
  if (error) throw new Error(error.message);
  return (data ?? []).filter((file) => isShotName(file.name)).map((file) => toShot(kind, id, file.name));
}

export type AddShotResult = { shot: CardShot; error?: undefined } | { shot?: undefined; error: string };

export async function addCardShot(kind: CardShotKind, id: string, bytes: Buffer): Promise<AddShotResult> {
  const supabase = storage();
  const { data: card } = await supabase.from(kind === "card" ? "cards" : "carousels").select("id").eq("id", id).maybeSingle();
  if (!card) return { error: "Карточка не найдена" };
  if ((await listCardShots(kind, id)).length >= MAX_CARD_SHOTS) return { error: `В карточке уже ${MAX_CARD_SHOTS} скринов. Удали ненужный и попробуй ещё раз.` };

  // Made again from its pixels: only a real picture gets in, and without the place and phone written by the camera.
  let image: Buffer;
  try {
    image = await sharp(bytes, { limitInputPixels: 50_000_000 }).rotate().resize({ width: 3000, height: 16000, fit: "inside", withoutEnlargement: true }).webp({ quality: 86 }).toBuffer();
  } catch {
    return { error: "Не получилось прочитать картинку. Подойдёт JPG или PNG." };
  }

  const name = `${Date.now()}-${randomBytes(8).toString("hex")}.webp`;
  const upload = () => supabase.storage.from(BUCKET).upload(`${folder(kind, id)}/${name}`, image, { contentType: "image/webp" });
  let { error } = await upload();
  if (bucketMissing(error)) {
    // The very first screenshot: the bucket makes itself, nothing to set up by hand.
    const created = await supabase.storage.createBucket(BUCKET, { public: false });
    if (created.error && !/already exists/i.test(created.error.message)) throw new Error(created.error.message);
    ({ error } = await upload());
  }
  if (error) throw new Error(error.message);
  return { shot: toShot(kind, id, name) };
}

export async function removeCardShot(kind: CardShotKind, id: string, name: string) {
  const { error } = await storage().storage.from(BUCKET).remove([`${folder(kind, id)}/${name}`]);
  if (error) throw new Error(error.message);
}

/** The card is deleted for good: its screenshots go too. Never breaks the delete itself. */
export async function removeAllCardShots(kind: CardShotKind, id: string) {
  try {
    if (!isShotCardId(id)) return;
    const shots = await listCardShots(kind, id);
    if (shots.length) await storage().storage.from(BUCKET).remove(shots.map((shot) => `${folder(kind, id)}/${shot.name}`));
  } catch (error) {
    console.error("Removing card screenshots failed", { kind, id, error: error instanceof Error ? error.message : error });
  }
}

export async function readCardShot(kind: CardShotKind, id: string, name: string, small: boolean) {
  const { data, error } = await storage().storage.from(BUCKET).download(`${folder(kind, id)}/${name}`);
  if (error || !data) return null;
  const bytes = Buffer.from(await data.arrayBuffer());
  return small ? sharp(bytes).resize(330, 440, { fit: "cover", position: "left top" }).webp({ quality: 78 }).toBuffer() : bytes;
}
