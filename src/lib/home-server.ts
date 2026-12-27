import "server-only";
import { createClient } from "@supabase/supabase-js";
import { searchJobs } from "./jobs/search-server";

/** Real openings right now, or null when the database cannot be reached: then the page simply leaves the number out. */
export async function openJobs(): Promise<number | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  try {
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(6000) }) } });
    return (await searchJobs(client, { source: "live" }, null, 1)).live || null;
  } catch { return null; }
}
