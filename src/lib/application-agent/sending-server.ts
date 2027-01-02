import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { experienceYears } from "@/lib/cv-analysis/score";
import { signedInClient } from "@/lib/cv-analysis/server";
import { languageRowSchema, levelLabel } from "@/lib/languages";
import { historyAccess } from "@/lib/profile-history-server";
import { trackerAccess } from "@/lib/tracker/server";
import { blockedReasons, defaultRules, eventSchema, practiceForm, submissionSchema, type AgentHistoryEvent, type AgentRules, type BlockedReason, type FormProfile, type Submission } from "./sending";
import type { SendAccess } from "./sending-handlers";

export async function readRules(client: SupabaseClient): Promise<AgentRules> {
  const { data, error } = await client.from("application_settings").select("consent_at,daily_limit,min_match,excluded_companies").maybeSingle();
  if (error) throw new Error("Rules unavailable");
  return data ? { consent: data.consent_at !== null, dailyLimit: data.daily_limit, minMatch: data.min_match, excluded: data.excluded_companies } : defaultRules;
}

/** The newest submission of each job. */
export async function readSubmissions(client: SupabaseClient, jobId?: string): Promise<Submission[]> {
  let query = client.from("application_submissions").select("job_id,status,reference,error,attempts,started_at,sent_at,payload").order("started_at", { ascending: false }).limit(jobId ? 1 : 100);
  if (jobId) query = query.eq("job_id", jobId);
  const { data, error } = await query;
  if (error) throw new Error("Submissions unavailable");
  const newest = new Map<string, Submission>();
  for (const row of data ?? []) {
    const item = submissionSchema.safeParse({ jobId: row.job_id, status: row.status, reference: row.reference, error: row.error, attempts: row.attempts, startedAt: row.started_at, sentAt: row.sent_at, payload: row.payload });
    if (item.success && !newest.has(item.data.jobId)) newest.set(item.data.jobId, item.data);
  }
  return [...newest.values()];
}

/** The newest changes, of one job or of everything. */
export async function readHistory(client: SupabaseClient, jobId?: string): Promise<AgentHistoryEvent[]> {
  let query = client.from("application_events").select("id,kind,detail,created_at").order("id", { ascending: false }).limit(100);
  if (jobId) query = query.eq("job_id", jobId);
  const { data, error } = await query;
  if (error) throw new Error("History unavailable");
  return (data ?? []).flatMap(row => { const event = eventSchema.safeParse({ id: row.id, kind: row.kind, detail: row.detail, createdAt: row.created_at }); return event.success ? [event.data] : []; });
}

/** What the form may be filled with. Nothing sensitive is stored in the profile, so nothing sensitive can be filled in. */
export async function readFormProfile(client: SupabaseClient, userId: string): Promise<FormProfile> {
  const [profile, user, history, languages] = await Promise.all([
    client.from("profiles").select("full_name,location,education_summary").eq("id", userId).single(), client.auth.getUser(), historyAccess(client, userId).readAll(),
    client.from("profile_languages").select("id,language,level,test,score,test_date,revision").eq("user_id", userId)
  ]);
  if (profile.error || languages.error) throw new Error("Profile unavailable");
  const degree = history.education[0];
  return {
    name: profile.data.full_name, location: profile.data.location, email: user.data.user?.email ?? "",
    education: degree ? `${degree.degree}, ${degree.institution}` : profile.data.education_summary,
    languages: languages.data.flatMap(row => { const item = languageRowSchema.safeParse(row); return item.success ? [`${item.data.language} (${levelLabel(item.data.level)})`] : []; }).join(", "),
    years: experienceYears(history.experience)
  };
}

const begun = z.discriminatedUnion("status", [
  z.object({ status: z.literal("ready"), id: z.uuid() }), z.object({ status: z.literal("sent") }),
  z.object({ status: z.literal("blocked"), reason: z.enum(Object.keys(blockedReasons) as [BlockedReason, ...BlockedReason[]]) })
]);

export async function authorizeSending(request: Request): Promise<SendAccess | null> {
  const session = await signedInClient();
  if (!session) return null;
  const { client, userId } = session;
  async function call(name: string, args: Record<string, unknown>) {
    const { data, error } = await client.rpc(name, args);
    if (error) throw new Error("Sending unavailable");
    return data as unknown;
  }
  // Lets a test on a developer's computer see a failed delivery. Ignored in production.
  const pretendDown = process.env.NODE_ENV !== "production" && request.headers.get("x-practice-employer") === "down";
  return {
    userId,
    async form(jobId) { const job = await trackerAccess(client, userId).job!(jobId); return job && practiceForm(job, await readFormProfile(client, userId)); },
    async begin(jobId, answers) { return begun.parse(await call("begin_application_submission", { p_job_id: jobId, p_answers: answers })); },
    async deliver(id) { if (pretendDown) throw new Error("Practice employer is down"); await call("deliver_to_practice_employer", { p_id: id }); },
    async finish(id, error) { await call("finish_application_submission", { p_id: id, p_error: error }); },
    async submission(jobId) { return (await readSubmissions(client, jobId))[0] ?? null; },
    async withdraw(jobId) { return await call("withdraw_application", { p_job_id: jobId }) === true; },
    async saveRules(rules) { await call("save_application_settings", { p_consent: rules.consent, p_daily_limit: rules.dailyLimit, p_min_match: rules.minMatch, p_excluded: rules.excluded }); }
  };
}
