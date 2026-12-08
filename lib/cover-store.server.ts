import "server-only";

import { type DropboxPreviewVariant, isDropboxUrl, isOwnStorageUrl, isProxiedImageUrl, storedCoverBucket, storedCoverPath, storedCoverUrl } from "@/lib/dropbox-links";
import { fetchDropboxThumbnailVariant, transformImageVariant } from "@/lib/dropbox-thumbnail.server";
import { createSupabaseServiceClient } from "@/lib/supabase/server";

// Saved cover copies (see "Saved covers" in lib/dropbox-links.ts).

/** A copy bigger than this is not saved, so the free storage never fills up with originals. */
const MAX_SAVED_BYTES = 1_500_000;

/** Browsers keep a cover for a week; the copy is the same file for the same link. */
export const SAVED_COVER_CACHE_SECONDS = 604800;

export async function readStoredCover(link: string, variant?: DropboxPreviewVariant) {
  const url = storedCoverUrl(link, variant);
  if (!url) return null;
  try {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) return null;
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.startsWith("image/")) return null;
    return { bytes: await response.arrayBuffer(), contentType };
  } catch {
    return null;
  }
}

export async function saveStoredCover(link: string, variant: DropboxPreviewVariant | undefined, bytes: ArrayBuffer, contentType: string) {
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_SAVED_BYTES || !contentType.startsWith("image/")) return;
  const path = storedCoverPath(link, variant);
  const supabase = createSupabaseServiceClient();
  if (!path || !supabase) return;

  const { error } = await supabase.storage.from(storedCoverBucket()).upload(path, Buffer.from(bytes), {
    contentType,
    cacheControl: String(SAVED_COVER_CACHE_SECONDS),
    upsert: true
  });
  if (error) console.error("Saving cover copy failed", { path, error: error.message });
}

const VARIANTS: (DropboxPreviewVariant | undefined)[] = ["canvas-512", undefined];

/**
 * Which sizes get a saved copy. Dropbox: both (the grid one and the big one).
 * Uploaded photos: only the grid one, the big one is the uploaded file itself (already compressed).
 */
export function savesCopy(link: string, variant?: DropboxPreviewVariant) {
  if (isDropboxUrl(link)) return true;
  return isOwnStorageUrl(link) && variant === "canvas-512";
}

function copyVariants(link: string) {
  return VARIANTS.filter((variant) => savesCopy(link, variant));
}

/** The picture for a link: from Dropbox (compressed) or from our own Storage (grid size compressed). */
export async function fetchCoverImage(link: string, variant?: DropboxPreviewVariant) {
  if (isDropboxUrl(link)) return fetchDropboxThumbnailVariant(link, variant);
  if (!isOwnStorageUrl(link)) return null;

  const response = await fetch(link, { cache: "no-store" });
  const contentType = response.headers.get("content-type") || "";
  if (!response.ok || !contentType.startsWith("image/")) {
    console.error("Stored image request failed", { link, status: response.status, contentType });
    return null;
  }
  const image = { bytes: await response.arrayBuffer(), contentType, cacheControl: "" };
  return variant === "canvas-512" ? transformImageVariant(image, variant) : image;
}

async function storedCoverExists(link: string, variant?: DropboxPreviewVariant) {
  const url = storedCoverUrl(link, variant);
  if (!url) return false;
  try {
    const response = await fetch(url, { method: "HEAD", cache: "no-store" });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Called when a card is saved: makes the saved copies of its cover (Dropbox: grid and big size,
 * uploaded photo: grid size), so even the first view is fast.
 */
export async function prepareStoredCovers(link: string | null | undefined) {
  if (!link || !isProxiedImageUrl(link)) return;
  for (const variant of copyVariants(link)) {
    try {
      if (await storedCoverExists(link, variant)) continue;
      const image = await fetchCoverImage(link, variant);
      if (image) await saveStoredCover(link, variant, image.bytes, image.contentType);
    } catch (error) {
      console.error("Preparing cover copy failed", { link, variant, error: error instanceof Error ? error.message : String(error) });
    }
  }
}

/** Removes the saved copies of a cover link that is no longer used. */
export async function removeStoredCovers(link: string | null | undefined) {
  if (!link || !isProxiedImageUrl(link)) return;
  const supabase = createSupabaseServiceClient();
  if (!supabase) return;
  const paths = copyVariants(link).map((variant) => storedCoverPath(link, variant)).filter((path): path is string => Boolean(path));
  const { error } = await supabase.storage.from(storedCoverBucket()).remove(paths);
  if (error) console.error("Removing cover copies failed", { link, error: error.message });
}

/** Same as removeStoredCovers, but keeps the copies while another reel or carousel still uses the link. */
export async function removeStoredCoversIfUnused(link: string | null | undefined) {
  if (!link || !isProxiedImageUrl(link)) return;
  const supabase = createSupabaseServiceClient();
  if (!supabase) return;
  const [cards, covers, previews] = await Promise.all([
    supabase.from("cards").select("id", { count: "exact", head: true }).eq("thumbnail_url", link),
    supabase.from("carousels").select("id", { count: "exact", head: true }).eq("cover_url", link),
    supabase.from("carousels").select("id", { count: "exact", head: true }).eq("preview_url", link)
  ]);
  if (cards.error || covers.error || previews.error) return;
  if ((cards.count ?? 0) + (covers.count ?? 0) + (previews.count ?? 0) > 0) return;
  await removeStoredCovers(link);
}
