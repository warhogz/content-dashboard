import { runAsAgent } from "@/lib/agent/context";
import { AGENT_TOOLS, callTool, ToolError } from "@/lib/agent/tools";

/*
  A small MCP server (Model Context Protocol, "Streamable HTTP" without sessions):
  every request is one JSON-RPC message (or a batch), every answer is plain JSON.
  That is all Claude and ChatGPT connectors need: initialize, tools/list, tools/call.
*/

const SUPPORTED_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

export const MCP_INSTRUCTIONS = [
  "Это админка сайта NOBÉL Content (nobel-content.vercel.app): ролики Рилс и YouTube, посты и карусели, План публикаций, блогеры и пресса двух аккаунтов Instagram — LA и Mena.",
  "Начни с site_overview: там правила, статусы и списки проектов.",
  "Карточки ищи через list_cards / list_carousels и меняй по id. Перед массовыми изменениями покажи человеку, что собираешься сделать.",
  "System Carousels (list_carousels) — пронумерованные карусели; статус только «Не готово» или «Готово», а чего ждём — плашками (update_carousel: flags, add_flags, remove_flags; можно свой текст, например «ждём текст от Ксюши»). Блок «Карусели» внизу того же раздела — это карточки формата «Карусель или пост» (list_cards format=post).",
  "Удалять навсегда нельзя: ролики и посты — в корзину (set_card_state, state=trash), карусели — в архив (update_carousel, archived=true).",
  "Даты — в виде ГГГГ-ММ-ДД. В Плане дни только пн–чт: основной ролик (main) и два запасных (alt1, alt2)."
].join("\n");

type RpcMessage = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };

function reply(id: RpcMessage["id"], result: unknown) {
  return { jsonrpc: "2.0", id: id ?? null, result };
}

function rpcError(id: RpcMessage["id"], code: number, message: string) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

function toolList() {
  return AGENT_TOOLS.map((tool) => ({
    name: tool.name,
    title: tool.title,
    description: tool.description,
    inputSchema: tool.inputSchema,
    annotations: {
      title: tool.title,
      readOnlyHint: Boolean(tool.readOnly),
      destructiveHint: false,
      idempotentHint: Boolean(tool.readOnly),
      openWorldHint: false
    }
  }));
}

async function handle(agent: string, message: RpcMessage) {
  const { id, method, params } = message;
  // Notifications (no id) need no answer.
  const isNotification = id === undefined;

  switch (method) {
    case "initialize": {
      const asked = String(params?.protocolVersion || "");
      return reply(id, {
        protocolVersion: SUPPORTED_VERSIONS.includes(asked) ? asked : SUPPORTED_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "nobel-content", title: "NOBÉL Content — админка", version: "1.0.0" },
        instructions: MCP_INSTRUCTIONS
      });
    }
    case "ping":
      return isNotification ? null : reply(id, {});
    case "tools/list":
      return reply(id, { tools: toolList() });
    case "tools/call": {
      const name = String(params?.name || "");
      const args = (params?.arguments ?? {}) as Record<string, unknown>;
      try {
        const result = await runAsAgent(agent, () => callTool(agent, name, args));
        return reply(id, { content: [{ type: "text", text: JSON.stringify(result, null, 1) }], isError: false });
      } catch (error) {
        const text = error instanceof ToolError ? error.message : `Ошибка сервера: ${error instanceof Error ? error.message : String(error)}`;
        if (!(error instanceof ToolError)) console.error("[agent] tool crashed", name, error);
        return reply(id, { content: [{ type: "text", text }], isError: true });
      }
    }
    case "resources/list":
      return reply(id, { resources: [] });
    case "prompts/list":
      return reply(id, { prompts: [] });
    default:
      if (isNotification || method?.startsWith("notifications/")) return null;
      return rpcError(id, -32601, `Method not found: ${method}`);
  }
}

export async function handleMcpRequest(request: Request, agent: string | null) {
  if (!agent) {
    return Response.json(rpcError(null, -32001, "Нет доступа: неверный или пустой ключ агента"), { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(rpcError(null, -32700, "Parse error"), { status: 400 });
  }

  const messages = (Array.isArray(body) ? body : [body]) as RpcMessage[];
  const answers = (await Promise.all(messages.map((message) => handle(agent, message)))).filter(Boolean);
  if (!answers.length) return new Response(null, { status: 202 });
  return Response.json(Array.isArray(body) ? answers : answers[0], { headers: { "Cache-Control": "no-store" } });
}

/** GET (server-sent events) is not used: every answer comes back in the POST response. */
export function mcpMethodNotAllowed() {
  return new Response("Use POST (MCP Streamable HTTP)", { status: 405, headers: { Allow: "POST" } });
}
