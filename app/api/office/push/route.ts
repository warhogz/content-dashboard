import { agentForKey, keyFromHeaders } from "@/lib/agent/keys";
import { writeOfficeState } from "@/lib/office/store";

// The team computer sends its office files here: POST JSON {files:{"office/status.json": "...", ...}}
// with "Authorization: Bearer <agent key>" (same keys as /admin/agents). See docs/office.md.
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const agent = agentForKey(keyFromHeaders(request.headers));
  if (!agent) return Response.json({ ok: false, error: "Нет доступа: неверный или пустой ключ агента" }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: "Тело запроса — не JSON" }, { status: 400 });
  }

  try {
    const result = await writeOfficeState(agent, body);
    console.info("[agent]", JSON.stringify({ agent, tool: "office_push", files: result.saved }));
    return Response.json({ ok: true, ...result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return Response.json({ ok: false, error: error instanceof Error ? error.message : String(error) }, { status: 400 });
  }
}
