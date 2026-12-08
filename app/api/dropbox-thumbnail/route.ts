import { after, NextRequest } from "next/server";
import { type DropboxPreviewVariant, isProxiedImageUrl } from "@/lib/dropbox-links";
import { fetchCoverImage, readStoredCover, SAVED_COVER_CACHE_SECONDS, saveStoredCover, savesCopy } from "@/lib/cover-store.server";

// Every cover picture the phones see comes through here, from our own site address:
// Dropbox links and photos uploaded to our Supabase Storage. Other addresses are refused.

export const runtime = "nodejs";

// Browsers keep a cover for a week, Vercel's CDN for a month.
const COVER_CACHE = `public, max-age=${SAVED_COVER_CACHE_SECONDS}, s-maxage=2592000, stale-while-revalidate=604800`;
// A broken link is not asked again for ten minutes (it used to be retried on every page view).
const BROKEN_CACHE = "public, max-age=600, s-maxage=600";

function parseVariant(value: string | null): DropboxPreviewVariant | undefined {
  if (value === "canvas-512") {
    return value;
  }

  return undefined;
}

function broken() {
  return new Response("Unable to load Dropbox image", {
    status: 502,
    headers: {
      "Cache-Control": BROKEN_CACHE
    }
  });
}

export async function GET(request: NextRequest) {
  const originalUrl = request.nextUrl.searchParams.get("url");
  const variant = parseVariant(request.nextUrl.searchParams.get("variant"));

  if (!originalUrl || !isProxiedImageUrl(originalUrl)) {
    return new Response("Invalid image URL", { status: 400 });
  }
  const keepCopy = savesCopy(originalUrl, variant);

  // 1. A copy saved earlier: no trip to Dropbox, no compressing again.
  const stored = keepCopy ? await readStoredCover(originalUrl, variant) : null;
  if (stored) {
    return new Response(stored.bytes, {
      status: 200,
      headers: {
        "Content-Type": stored.contentType,
        "Cache-Control": COVER_CACHE
      }
    });
  }

  // 2. First time: make the compressed picture and save a copy after answering.
  try {
    const thumbnail = await fetchCoverImage(originalUrl, variant);
    if (!thumbnail) {
      console.error("Dropbox thumbnail route returned 502", {
        originalUrl,
        variant
      });

      return broken();
    }

    if (keepCopy) after(() => saveStoredCover(originalUrl, variant, thumbnail.bytes, thumbnail.contentType));

    return new Response(thumbnail.bytes, {
      status: 200,
      headers: {
        "Content-Type": thumbnail.contentType,
        "Cache-Control": COVER_CACHE
      }
    });
  } catch (error) {
    console.error("Dropbox thumbnail route crashed", {
      originalUrl,
      variant,
      error: error instanceof Error
        ? {
            name: error.name,
            message: error.message,
            stack: error.stack,
            cause: error.cause ? String(error.cause) : undefined
          }
        : String(error)
    });

    return broken();
  }
}
