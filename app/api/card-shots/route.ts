import { NextRequest, NextResponse } from "next/server";
import { MAX_SHOT_BYTES } from "@/lib/card-shots";
import { addCardShot, isShotCardId, isShotKind, isShotName, listCardShots, removeCardShot } from "@/lib/card-shots.server";
import { hasSupabase } from "@/lib/supabase/server";

// Statistics screenshots of a card: list, add, delete. Like the «Опубликован» mark and the REF link
// they work without signing in, so a request can only touch the screenshots of one existing card.
// ?kind=card|carousel&id=<uuid>[&name=<file>]

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const answer = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

async function handle(request: NextRequest, work: (kind: "card" | "carousel", id: string) => Promise<Response>) {
  // No database (local preview): the page keeps the pictures to itself.
  if (!hasSupabase()) return answer({ preview: true, shots: [] });
  if (request.method !== "GET" && request.headers.get("sec-fetch-site") === "cross-site") return answer({ error: "Нельзя" }, 403);
  const kind = request.nextUrl.searchParams.get("kind");
  const id = request.nextUrl.searchParams.get("id");
  if (!isShotKind(kind) || !isShotCardId(id)) return answer({ error: "Карточка не найдена" }, 400);
  try {
    return await work(kind, id);
  } catch (error) {
    console.error("Card screenshots failed", { method: request.method, kind, id, error: error instanceof Error ? error.message : error });
    return answer({ error: "Не получилось. Попробуй ещё раз." }, 500);
  }
}

export async function GET(request: NextRequest) {
  return handle(request, async (kind, id) => answer({ shots: await listCardShots(kind, id) }));
}

export async function POST(request: NextRequest) {
  return handle(request, async (kind, id) => {
    if (Number(request.headers.get("content-length") || 0) > MAX_SHOT_BYTES) return answer({ error: "Картинка слишком большая" }, 413);
    const bytes = Buffer.from(await request.arrayBuffer());
    if (!bytes.length) return answer({ error: "Картинка пустая" }, 400);
    if (bytes.length > MAX_SHOT_BYTES) return answer({ error: "Картинка слишком большая" }, 413);
    const result = await addCardShot(kind, id, bytes);
    return result.error !== undefined ? answer({ error: result.error }, 400) : answer({ shot: result.shot });
  });
}

export async function DELETE(request: NextRequest) {
  return handle(request, async (kind, id) => {
    const name = request.nextUrl.searchParams.get("name");
    if (!isShotName(name)) return answer({ error: "Скрин не найден" }, 400);
    await removeCardShot(kind, id, name);
    return answer({ ok: true });
  });
}
