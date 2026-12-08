import { NextRequest, NextResponse } from "next/server";
import { isDropboxUrl, normalizeDropboxSharedLink } from "@/lib/dropbox-links";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Gives the phone the video file itself instead of a Dropbox page.
// Reels are stored as Dropbox shared folders: find the video inside and redirect to a
// temporary direct link. If that is not possible, fall back to Dropbox's own download (?dl=1).

const VIDEO = /\.(mp4|mov|m4v|webm)$/i;

type Entry = { ".tag": string; name: string; path_lower?: string; size?: number };

async function dropbox(endpoint: string, body: unknown, token: string) {
  const response = await fetch(`https://api.dropboxapi.com/2/${endpoint}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store"
  });
  if (!response.ok) return null;
  return response.json();
}

function pickVideo(entries: Entry[]) {
  return entries
    .filter((entry) => entry[".tag"] === "file" && VIDEO.test(entry.name))
    .sort((a, b) => (b.size ?? 0) - (a.size ?? 0))[0];
}

async function directVideoLink(sharedUrl: string, token: string) {
  const meta = (await dropbox("sharing/get_shared_link_metadata", { url: sharedUrl }, token)) as Entry | null;
  if (!meta?.path_lower) return null;

  let path = meta.path_lower;
  if (meta[".tag"] === "folder") {
    const listing = (await dropbox("files/list_folder", { path, limit: 200 }, token)) as { entries?: Entry[] } | null;
    const video = pickVideo(listing?.entries ?? []);
    if (!video?.path_lower) return null;
    path = video.path_lower;
  } else if (!VIDEO.test(meta.name)) {
    return null;
  }

  const temp = (await dropbox("files/get_temporary_link", { path }, token)) as { link?: string } | null;
  return temp?.link ?? null;
}

function dropboxDownload(sharedUrl: string) {
  const url = new URL(sharedUrl);
  url.searchParams.set("dl", "1");
  return url.toString();
}

export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("url") || "";
  if (!isDropboxUrl(raw)) {
    return NextResponse.json({ error: "Скачать можно только ссылки Dropbox" }, { status: 400 });
  }

  const shared = normalizeDropboxSharedLink(raw);
  if (!shared) return NextResponse.json({ error: "Неверная ссылка" }, { status: 400 });

  const token = process.env.DROPBOX_ACCESS_TOKEN?.trim();
  if (token) {
    try {
      const direct = await directVideoLink(shared, token);
      if (direct) return NextResponse.redirect(direct, { status: 302, headers: { "Cache-Control": "no-store" } });
    } catch (error) {
      console.error("Direct video link failed, using Dropbox download", error);
    }
  }

  return NextResponse.redirect(dropboxDownload(shared), { status: 302, headers: { "Cache-Control": "no-store" } });
}
