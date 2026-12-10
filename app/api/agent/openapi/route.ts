import { MCP_INSTRUCTIONS } from "@/lib/agent/mcp";
import { AGENT_TOOLS } from "@/lib/agent/tools";

// OpenAPI schema of the agent tools, for a ChatGPT custom GPT (Actions → Import from URL). No secrets here.
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  const paths: Record<string, unknown> = {};
  for (const tool of AGENT_TOOLS) {
    paths[`/api/agent/tools/${tool.name}`] = {
      post: {
        operationId: tool.name,
        summary: tool.title,
        description: tool.description.slice(0, 300),
        "x-openai-isConsequential": !tool.readOnly,
        requestBody: { required: true, content: { "application/json": { schema: tool.inputSchema } } },
        responses: {
          "200": { description: "Готово", content: { "application/json": { schema: { $ref: "#/components/schemas/Result" } } } },
          "400": { description: "Ошибка в запросе", content: { "application/json": { schema: { $ref: "#/components/schemas/Result" } } } }
        }
      }
    };
  }

  return Response.json(
    {
      openapi: "3.1.0",
      info: { title: "NOBÉL Content — админка для агентов", version: "1.0.0", description: MCP_INSTRUCTIONS },
      servers: [{ url: origin }],
      paths,
      components: {
        schemas: {
          Result: {
            type: "object",
            properties: { ok: { type: "boolean" }, result: { type: "object", additionalProperties: true }, error: { type: "string" } }
          }
        },
        securitySchemes: { agentKey: { type: "http", scheme: "bearer" } }
      },
      security: [{ agentKey: [] }]
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
