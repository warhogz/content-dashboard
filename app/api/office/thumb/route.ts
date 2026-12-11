import { isOfficeToken, readOfficeThumb } from "@/lib/office/store";

// Pin previews for the secret office page: /api/office/thumb?t=<token>&f=<file>&v=<version>.
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  if (!isOfficeToken(params.get("t"))) return new Response("Not found", { status: 404 });
  const thumb = await readOfficeThumb(params.get("f") || "").catch(() => null);
  if (!thumb) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(thumb.bytes), {
    headers: { "Content-Type": thumb.type, "Cache-Control": "private, max-age=604800, immutable", "X-Robots-Tag": "noindex" }
  });
}
