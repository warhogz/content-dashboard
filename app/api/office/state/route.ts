import { isOfficeToken, readOfficeState } from "@/lib/office/store";

// What the secret office page polls. Same answer as «not found» for a wrong token.
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("t");
  if (!isOfficeToken(token)) return new Response("Not found", { status: 404 });
  try {
    return Response.json(await readOfficeState(), { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
  } catch (error) {
    console.error("[office] read failed", error);
    return Response.json({ files: {}, updated_at: null }, { status: 500 });
  }
}
