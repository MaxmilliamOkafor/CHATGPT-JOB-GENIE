import { createClient } from "npm:@supabase/supabase-js@2";
import { authenticateCronRequest } from "./cron-auth.ts";
export async function requestUser(req: Request): Promise<string | null> {
  const match = /^Bearer ([^\s,]+)$/.exec(req.headers.get("authorization") || "");
  if (!match) return null;
  try {
    const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false } });
    const { data, error } = await client.auth.getUser(match[1]);
    return !error && data.user ? data.user.id : null;
  } catch { return null; }
}
export async function scheduledOrUser(req: Request): Promise<boolean> {
  return authenticateCronRequest(req) === null || !!(await requestUser(req));
}
