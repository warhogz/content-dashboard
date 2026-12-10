import { AsyncLocalStorage } from "node:async_hooks";

/*
  Marks a request that came from an AI agent with a valid key (see lib/agent/keys.ts).
  Only the agent routes in app/api/agent/* call runAsAgent, after checking the key,
  so a call from a browser never carries this mark.
*/
const agentStore = new AsyncLocalStorage<{ agent: string }>();

export function runAsAgent<T>(agent: string, task: () => Promise<T>) {
  return agentStore.run({ agent }, task);
}

/** Name of the agent doing the current request, or null for a normal visit. */
export function currentAgent() {
  return agentStore.getStore()?.agent ?? null;
}
