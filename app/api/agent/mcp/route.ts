import { agentForKey, keyFromHeaders } from "@/lib/agent/keys";
import { handleMcpRequest, mcpMethodNotAllowed } from "@/lib/agent/mcp";

// MCP for agents that can send a header: "Authorization: Bearer <key>" (Claude Code, scripts).
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  return handleMcpRequest(request, agentForKey(keyFromHeaders(request.headers)));
}

export const GET = mcpMethodNotAllowed;
export const DELETE = mcpMethodNotAllowed;
