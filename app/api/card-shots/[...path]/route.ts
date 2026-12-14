import { NextRequest } from "next/server";
import { isShotCardId, isShotKind, isShotName, readCardShot } from "@/lib/card-shots.server";

// The picture itself: /api/card-shots/<kind>/<card id>/<file>[?small=1]. The bucket is private, phones ask only our site.

export const runtime = "nodejs";

export async function GET(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const [kind, id, name, ...rest] = (await params).path;
  if (rest.length || !isShotKind(kind) || !isShotCardId(id) || !isShotName(name)) return new Response("Not found", { status: 404 });
  try {
    const bytes = await readCardShot(kind, id, name, request.nextUrl.searchParams.has("small"));
    if (!bytes) return new Response("Not found", { status: 404 });
    return new Response(new Uint8Array(bytes), {
      // The name is new for every screenshot, so a copy in the browser never gets old. Not kept on shared servers.
      headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=31536000, immutable", "X-Robots-Tag": "noindex" }
    });
  } catch (error) {
    console.error("Card screenshot read failed", { kind, id, name, error: error instanceof Error ? error.message : error });
    return new Response("Error", { status: 500 });
  }
}
