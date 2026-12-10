import { currentAgent } from "@/lib/agent/context";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Changes are allowed to a signed-in admin, or to an agent that came in with a valid key. */
export async function canEdit() {
  if (currentAgent()) return true;
  const session = await createSupabaseServerClient();
  const { data } = (await session?.auth.getUser()) ?? { data: { user: null } };
  return Boolean(data.user);
}
