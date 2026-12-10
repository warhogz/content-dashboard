import { agentForKey } from "@/lib/agent/keys";
import { handleMcpRequest, mcpMethodNotAllowed } from "@/lib/agent/mcp";

// MCP with the key in the address, for Claude and ChatGPT connectors (they only take a URL).
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  return handleMcpRequest(request, agentForKey(decodeURIComponent(key)));
}

export const GET = mcpMethodNotAllowed;
export const DELETE = mcpMethodNotAllowed;
