import "server-only";
import { createClient } from "@supabase/supabase-js";
import { unstable_cache } from "next/cache";
import { after } from "next/server";
import { searchJobs } from "./jobs/search-server";

const hourly = unstable_cache(async () => {
  const count = await countJobs();
  if (count === null) throw new Error("No number"); // A failure is not remembered for an hour.
  return count;
}, ["home-open-jobs"], { revalidate: 3600 });

/** Real openings, counted once an hour. A visitor never waits long for it: without an answer in a second the page leaves the number out. */
export async function openJobs(): Promise<number | null> {
  const count = hourly().catch(() => null);
  after(() => count); // Lets a slow count finish, so the next visitor has it.
  return Promise.race([count, new Promise<null>(resolve => setTimeout(resolve, 1000, null))]);
}

async function countJobs(): Promise<number | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  try {
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(6000) }) } });
    return (await searchJobs(client, { source: "live" }, null, 1)).live || null;
  } catch { return null; }
}
