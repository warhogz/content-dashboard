import "server-only";
import { after } from "next/server";
import sharp from "sharp";
import { fetchCoverImage, readStoredCover, saveStoredCover, savesCopy } from "@/lib/cover-store.server";
import { type DropboxPreviewVariant, isProxiedImageUrl } from "@/lib/dropbox-links";
import type { PlanPdfImages } from "@/lib/plan/pdf";

const TIMEOUT_MS = 12_000;

function timeLimit<T>(work: Promise<T | null>) {
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), TIMEOUT_MS);
  });
  return Promise.race([work.catch(() => null), limit]).finally(() => clearTimeout(timer));
}

async function coverBytes(link: string, variant?: DropboxPreviewVariant) {
  if (!isProxiedImageUrl(link)) {
    if (!/^https:\/\//i.test(link)) return null;
    const response = await fetch(link, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok || !(response.headers.get("content-type") || "").startsWith("image/")) return null;
    return response.arrayBuffer();
  }
  // The same saved copies as the site uses; a missing one is made and saved for next time.
  const keep = savesCopy(link, variant);
  const stored = keep ? await readStoredCover(link, variant) : null;
  if (stored) return stored.bytes;
  const image = await fetchCoverImage(link, variant);
  if (!image) return null;
  if (keep) after(() => saveStoredCover(link, variant, image.bytes, image.contentType));
  return image.bytes;
}

/** Covers for the PDF, cut to 4:5 JPEG. A cover that does not load is left out, the PDF is still made. */
export async function loadPlanPdfCovers(items: { id: string; link: string | null; big: boolean }[]): Promise<PlanPdfImages> {
  const images: PlanPdfImages = {};
  await Promise.all(
    items.map(async ({ id, link, big }) => {
      if (!link) return;
      try {
        const bytes = (await timeLimit(coverBytes(link, big ? undefined : "canvas-512"))) ?? (big && isProxiedImageUrl(link) ? await timeLimit(coverBytes(link, "canvas-512")) : null);
        if (!bytes) return;
        const cut = (width: number, height: number) => sharp(Buffer.from(bytes)).rotate().resize(width, height, { fit: "cover" }).flatten({ background: "#f3f0ed" }).jpeg({ quality: 78 }).toBuffer();
        const small = await cut(216, 270);
        images[id] = { small, big: big ? await cut(840, 1050) : small };
      } catch (error) {
        console.error("Plan PDF cover failed", { id, error: error instanceof Error ? error.message : error });
      }
    })
  );
  return images;
}

/** A picture kept whole (no cut), at most 1000 px wide: the «Все слайды» sheet of a carousel. */
export async function loadPdfWideImages(items: { id: string; link: string | null }[]) {
  const images: Record<string, { data: Buffer; width: number; height: number }> = {};
  await Promise.all(
    items.map(async ({ id, link }) => {
      if (!link) return;
      try {
        const bytes = await timeLimit(coverBytes(link));
        if (!bytes) return;
        const { data, info } = await sharp(Buffer.from(bytes)).rotate().resize({ width: 1000, withoutEnlargement: true }).flatten({ background: "#ffffff" }).jpeg({ quality: 78 }).toBuffer({ resolveWithObject: true });
        images[id] = { data, width: info.width, height: info.height };
      } catch (error) {
        console.error("PDF picture failed", { id, error: error instanceof Error ? error.message : error });
      }
    })
  );
  return images;
}
