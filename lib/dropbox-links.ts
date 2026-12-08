const DROPBOX_HOSTS = new Set(["www.dropbox.com", "dropbox.com", "dl.dropboxusercontent.com"]);
export type DropboxPreviewVariant = "canvas-512";

export function isDropboxUrl(value?: string | null) {
  if (!value) return false;

  try {
    const url = new URL(value);
    return DROPBOX_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

export function normalizeDropboxSharedLink(value: string) {
  try {
    const url = new URL(value);
    if (!DROPBOX_HOSTS.has(url.hostname)) return null;

    url.protocol = "https:";
    if (url.hostname === "dl.dropboxusercontent.com") {
      url.hostname = "www.dropbox.com";
    }

    url.searchParams.delete("raw");
    url.searchParams.delete("dl");

    return url.toString();
  } catch {
    return null;
  }
}

export function buildDropboxThumbnailProxyUrl(value: string, variant?: DropboxPreviewVariant) {
  const params = new URLSearchParams({
    url: value
  });

  if (variant) {
    params.set("variant", variant);
  }

  return `/api/dropbox-thumbnail?${params.toString()}`;
}

export function resolveCardPreviewUrl(
  value?: string | null,
  options?: {
    variant?: DropboxPreviewVariant;
  }
) {
  if (!value) return value ?? null;
  if (!isDropboxUrl(value)) return value;
  return buildDropboxThumbnailProxyUrl(value, options?.variant);
}

/* ---------- Saved covers ----------
   The first time a Dropbox cover is shown, the server makes a small copy and saves it in the
   public "thumbnails" bucket of Supabase Storage. After that every phone loads the copy straight
   from there: no trip to Dropbox, and the copy survives new deploys. The file name comes from the
   link itself, so the browser and the server find the same file without asking the database. */

const COVER_BUCKET = "thumbnails";

// Short, stable name for a text (the same result in the browser and on the server).
function hashText(value: string) {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let index = 0; index < value.length; index += 1) {
    const char = value.charCodeAt(index);
    h1 = Math.imul(h1 ^ char, 2654435761);
    h2 = Math.imul(h2 ^ char, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
}

/** Path of the saved copy inside the bucket, e.g. "covers/3f…a1-512". */
export function storedCoverPath(value: string, variant?: DropboxPreviewVariant) {
  const normalized = normalizeDropboxSharedLink(value);
  if (!normalized) return null;
  const size = variant === "canvas-512" ? "512" : "full";
  return `covers/${hashText(`${size}|${normalized}`)}-${size}`;
}

export function storedCoverBucket() {
  return COVER_BUCKET;
}

/** Public address of the saved copy (it may not exist yet: then the image falls back to the proxy). */
export function storedCoverUrl(value: string, variant?: DropboxPreviewVariant) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, "");
  if (!base) return null;
  const path = storedCoverPath(value, variant);
  return path ? `${base}/storage/v1/object/public/${COVER_BUCKET}/${path}` : null;
}

/** Addresses to try in order: the saved copy, then the proxy that makes it. Other links are used as they are. */
export function coverCandidates(value?: string | null, options?: { variant?: DropboxPreviewVariant }) {
  if (!value) return [];
  if (!isDropboxUrl(value)) return [value];
  const list = [storedCoverUrl(value, options?.variant), buildDropboxThumbnailProxyUrl(value, options?.variant)];
  return list.filter((url): url is string => Boolean(url));
}
