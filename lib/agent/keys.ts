import { createHash, timingSafeEqual } from "node:crypto";

/*
  Agent keys live only in the Vercel variable AGENT_API_KEYS (never in the code).
  Format: comma-separated keys, each optionally named: "claude:KEY1, chatgpt:KEY2" or just "KEY1".
  A key shorter than 24 characters is ignored, so a weak key can't be used by mistake.
*/
const MIN_KEY_LENGTH = 24;

type AgentKey = { name: string; key: string };

export function agentKeys(): AgentKey[] {
  const raw = process.env.AGENT_API_KEYS || "";
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item, index) => {
      const colon = item.indexOf(":");
      return colon > 0 ? { name: item.slice(0, colon).trim(), key: item.slice(colon + 1).trim() } : { name: `agent-${index + 1}`, key: item };
    })
    .filter((item) => item.key.length >= MIN_KEY_LENGTH);
}

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

/** Name of the agent that owns this key, or null. Compared in constant time. */
export function agentForKey(key: string | null | undefined): string | null {
  if (!key) return null;
  // People often paste the key the way it sits in Vercel ("chatgpt:KEY"), in quotes or with "Bearer ".
  // Accept those too: try the cleaned value, then the part after "name:".
  const cleaned = key.trim().replace(/^["']|["']$/g, "").replace(/^Bearer\s+/i, "").trim();
  const colon = cleaned.indexOf(":");
  const candidates = colon > 0 ? [cleaned, cleaned.slice(colon + 1).trim()] : [cleaned];
  let found: string | null = null;
  for (const candidate of candidates) {
    if (!candidate) continue;
    const given = digest(candidate);
    for (const item of agentKeys()) if (timingSafeEqual(given, digest(item.key))) found = item.name;
    if (found) break;
  }
  return found;
}

/** Key from "Authorization: Bearer …" (or the X-Api-Key header). */
export function keyFromHeaders(headers: Headers) {
  const auth = headers.get("authorization") || "";
  const bearer = auth.match(/^Bearer\s+(.+)$/i)?.[1];
  return bearer || headers.get("x-api-key") || null;
}
