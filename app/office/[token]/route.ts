import { readFile } from "node:fs/promises";
import path from "node:path";
import { isOfficeToken } from "@/lib/office/store";

/*
  Secret page with the live office: /office/<token>. No button leads here yet.
  The 3D scene is one self-contained file (office/scene.html, outside /public so it is not served on its own);
  this route hands it out with the address of its data.
*/
export const dynamic = "force-dynamic";

let cached: string | null = null;

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!isOfficeToken(token)) return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });

  cached ??= await readFile(path.join(process.cwd(), "office", "scene.html"), "utf8");
  const boot = `<script>window.OFFICE_SITE=${JSON.stringify({ api: `/api/office/state?t=${encodeURIComponent(token)}` })}</script>`;
  const html = cached.replace("<head>", `<head>\n<meta name="robots" content="noindex,nofollow">\n${boot}`);

  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "Referrer-Policy": "no-referrer"
    }
  });
}
