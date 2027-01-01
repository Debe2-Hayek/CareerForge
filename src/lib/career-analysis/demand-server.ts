import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { unstable_cache } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { freshnessWindowMs } from "../jobs/display";
import { retryOnce } from "../retry";
import { bearerToken } from "../supabase/bearer";
import { groupListings, type AddedCareer, type ListingsByCareer } from "./demand";

const PAGE = 1000, PAGES = 20;
const rowsSchema = z.array(z.object({ title: z.string(), company: z.string(), skills: z.array(z.string()), region: z.string().nullable(), work_mode: z.string().nullable(), experience_level: z.string().nullable() }));

/** Real current listings, sorted into careers. The conditions repeat the database's own rule, so a role somebody saved and that has closed is never counted. */
async function readListings(client: SupabaseClient, added: AddedCareer[]): Promise<ListingsByCareer> {
  const now = Date.now(), page = (index: number) => retryOnce(() => client.from("job_postings").select("title,company,skills,region,work_mode,experience_level", index ? undefined : { count: "exact" })
    .eq("is_fictional", false).eq("is_active", true).is("duplicate_of", null).gt("fetched_at", new Date(now - freshnessWindowMs).toISOString()).or(`expires_at.is.null,expires_at.gt.${new Date(now).toISOString()}`)
    .order("id").range(index * PAGE, (index + 1) * PAGE - 1).throwOnError());
  const first = await page(0), more = Math.min(Math.ceil((first.count ?? 0) / PAGE), PAGES) - 1;
  const rest = await Promise.all(Array.from({ length: Math.max(0, more) }, (_, index) => page(index + 1)));
  return groupListings([first, ...rest].flatMap(answer => rowsSchema.parse(answer.data)), added);
}

/**
 * The listings are public to every signed-in student and the same for all, so they are read once an hour for everyone.
 * The token only opens the read; it is not part of what is kept.
 */
export async function currentListings(client: SupabaseClient, added: AddedCareer[] = []): Promise<ListingsByCareer> {
  const sent = bearerToken((await headers()).get("authorization"));
  const token = sent === undefined ? (await client.auth.getSession()).data.session?.access_token : sent;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!token || !url || !key) throw new Error("Listings unavailable");
  return unstable_cache(() => readListings(createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${token}` }, fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(10000) }) }
  }), added), ["career-listings-1", JSON.stringify(added)], { revalidate: 3600 })();
}
