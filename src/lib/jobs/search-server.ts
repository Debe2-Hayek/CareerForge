import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { profileFromRow } from "../account/schemas";
import { sharedEmbeddings } from "../assistant/embeddings";
import { experienceYears } from "../cv-analysis/score";
import { historyAccess } from "../profile-history-server";
import { orInstead, retryOnce } from "../retry";
import { sharedAnswers } from "../shared-answer";
import { readTaxonomy } from "../taxonomy/server";
import { catalogJob } from "../tracker/schemas";
import { searchTerms } from "./search-words";
import { isField } from "./fields";
import { matchInput, type MatchInput } from "./match";
import { noPreferences, PAGE, preferencesSchema, type JobFilters, type JobPage, type JobPreferences, type Seeker } from "./search";

export type Matcher = { input: MatchInput; seeker: Seeker };

/** The person's profile, work history and preferences, ready for matching. Without history or preferences it still works. */
export async function readMatcher(client: SupabaseClient, userId: string): Promise<Matcher> {
  // Only makes the added skills known; without them the search still works.
  await readTaxonomy(client).catch(() => null);
  const [profile, history, saved] = await Promise.all([
    client.from("profiles").select("full_name,headline,location,bio,education_summary,project_summary,self_reported_skills").eq("id", userId).single(),
    historyAccess(client, userId).readAll().catch(() => null),
    client.from("job_preferences").select("fields,regions,modes,types").eq("user_id", userId).maybeSingle()
  ]);
  if (profile.error) throw new Error("Profile unavailable");
  const about = profileFromRow(profile.data);
  if (!about.education && history?.education[0]) about.education = history.education.slice(0, 2).map(item => `${item.degree}, ${item.institution}`).join(". ");
  const input = matchInput(about, (history?.experience ?? []).slice(0, 3).map(item => item.role), history ? experienceYears(history.experience) : null, sharedEmbeddings());
  // A choice made before the site listed computer science only may name a field that is gone.
  const preferences = preferencesSchema.catch(noPreferences).parse(saved.data ? { ...saved.data, fields: saved.data.fields.filter(isField) } : noPreferences);
  return { input, seeker: { goal: input.goal, field: input.field, preferences, known: input.skills.length > 0 || input.goal !== null } };
}

const pageSchema = z.object({ total: z.number(), live: z.number(), demo: z.number(), jobs: z.array(z.unknown()) });
/** Jobs change three times a day, so visitors who ask for the same list share it for a minute: a whole class can open the page together. */
const guestPages = sharedAnswers<JobPage>({ fresh: 60_000, usable: 15 * 60_000 });
/** One page of current listings. Without a matcher (guests) the newest come first and nothing personal is used. */
export function searchJobs(client: SupabaseClient, filters: JobFilters, matcher: Matcher | null, limit = PAGE, signal?: AbortSignal): Promise<JobPage> {
  if (matcher) return readJobs(client, filters, matcher, limit, signal);
  return guestPages(JSON.stringify([limit, ...Object.entries(filters).filter(([, value]) => value !== undefined).sort(([a], [b]) => a.localeCompare(b))]), () => readJobs(client, filters, null, limit));
}
/** How long a page waits for the person's own matches before it opens with the newest jobs. */
const PATIENCE = 5000;
/** The first jobs of a page. On a busy day the newest jobs come first, marked `late`, without any match label, and the page then asks for the matches itself. */
export function firstJobs(client: SupabaseClient, matcher: Matcher, limit = PAGE): Promise<{ page: JobPage; late: boolean }> {
  return orInstead(async signal => ({ page: await searchJobs(client, {}, matcher, limit, signal), late: false }), PATIENCE, async () => {
    const page = await searchJobs(client, {}, null, limit);
    return { page: { ...page, jobs: page.jobs.map(job => ({ ...job, fit: undefined, matched: undefined, closeness: undefined })) }, late: true };
  });
}
async function readJobs(client: SupabaseClient, filters: JobFilters, matcher: Matcher | null, limit: number, signal = new AbortController().signal): Promise<JobPage> {
  const wanted = matcher?.seeker.preferences ?? noPreferences;
  const data = await retryOnce(() => client.rpc("search_jobs", {
    p_terms: searchTerms(filters.search ?? ""), p_region: filters.region ?? null, p_mode: filters.mode ?? null, p_type: filters.type ?? null, p_level: filters.level ?? null,
    p_field: filters.field ?? null, p_listing: filters.source ?? null, p_skills: matcher?.input.skills ?? [], p_meaning: matcher?.input.meaning ?? null, p_goal: matcher?.input.goal ?? null,
    p_fields: wanted.fields.length ? wanted.fields : matcher?.input.field ? [matcher.input.field] : [], p_regions: wanted.regions, p_modes: wanted.modes, p_types: wanted.types, p_chosen: wanted.fields.length > 0,
    p_newest: !matcher || filters.sort === "newest", p_limit: limit, p_offset: filters.offset ?? 0
  }).abortSignal(signal).throwOnError().then(answer => answer.data));
  const page = pageSchema.parse(data);
  return { ...page, jobs: page.jobs.map(catalogJob) };
}

export async function savePreferences(client: SupabaseClient, userId: string, preferences: JobPreferences) {
  const { error } = await client.from("job_preferences").upsert({ user_id: userId, ...preferences }, { onConflict: "user_id" });
  if (error) throw error;
}
