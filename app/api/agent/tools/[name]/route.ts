import { runAsAgent } from "@/lib/agent/context";
import { agentForKey, keyFromHeaders } from "@/lib/agent/keys";
import { callTool, findTool, ToolError } from "@/lib/agent/tools";

// Plain HTTP for each tool: POST /api/agent/tools/<name> with a JSON body and "Authorization: Bearer <key>".
// Used by a ChatGPT custom GPT (Actions, schema at /api/agent/openapi) and by scripts.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request, { params }: { params: Promise<{ name: string }> }) {
  const agent = agentForKey(keyFromHeaders(request.headers));
  if (!agent) return Response.json({ ok: false, error: "Нет доступа: неверный или пустой ключ агента" }, { status: 401 });

  const { name } = await params;
  if (!findTool(name)) return Response.json({ ok: false, error: `Нет команды «${name}»` }, { status: 404 });

  let args: Record<string, unknown> = {};
  try {
    const text = await request.text();
    args = text.trim() ? JSON.parse(text) : {};
  } catch {
    return Response.json({ ok: false, error: "Тело запроса — не JSON" }, { status: 400 });
  }

  try {
    const result = await runAsAgent(agent, () => callTool(agent, name, args));
    return Response.json({ ok: true, result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof ToolError) return Response.json({ ok: false, error: error.message }, { status: 400 });
    console.error("[agent] tool crashed", name, error);
    return Response.json({ ok: false, error: "Ошибка сервера" }, { status: 500 });
  }
}
