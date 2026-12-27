import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { signedInClient } from "@/lib/cv-analysis/server";
import { isCurrentListing } from "@/lib/jobs/display";
import { learnHrefFor } from "@/lib/skill-check-links";
import { linkSkill } from "@/lib/skill-match";
import type { TrackerEntry } from "@/lib/tracker/schemas";
import { trackerAccess } from "@/lib/tracker/server";
import type { InsightsAccess } from "./handlers";
import { buildApplications, eventRowSchema, stepsBeforeRemoval, summarise, type StatusEvent, type TrackedJob } from "./model";

/** Every status change, oldest first. The database returns at most 1,000 rows at a time. */
async function readStatusEvents(client: SupabaseClient, userId: string, jobId?: string): Promise<StatusEvent[]> {
  const events: StatusEvent[] = [];
  for (let after = 0; ;) {
    let query = client.from("application_events").select("id,job_id,detail,created_at,happened_on").eq("user_id", userId).eq("kind", "status").gt("id", after);
    if (jobId) query = query.eq("job_id", jobId);
    const { data, error } = await query.order("id").limit(1000);
    if (error) throw new Error("History unavailable");
    for (const row of data) { const event = eventRowSchema.safeParse(row); if (event.success) events.push(event.data); }
    if (data.length < 1000) return events;
    after = data[data.length - 1].id;
  }
}

const toTracked = ({ jobId, status, createdAt, job }: TrackerEntry): TrackedJob => ({
  jobId, status, savedAt: createdAt, job: { title: job.title, company: job.company, practice: job.isFictional, mode: job.mode, region: job.region, skills: job.skills, open: isCurrentListing(job), expiresAt: job.expiresAt }
});

/** The day each tracked application reached its present status, with the person's own corrections. Null when it was never recorded. */
export async function readStepDates(client: SupabaseClient, userId: string, entries: TrackerEntry[]) {
  const steps = new Map(buildApplications(entries.map(toTracked), await readStatusEvents(client, userId), new Date().toISOString().slice(0, 10)).map(item => [item.jobId, item.steps.at(-1)!]));
  return Object.fromEntries(entries.flatMap(({ jobId, status, revision }) => { const step = steps.get(jobId); return step?.stage === status ? [[jobId, { revision, on: step.on }]] : []; }));
}

export async function readInsights(client: SupabaseClient, userId: string) {
  const [profile, languages, entries, events] = await Promise.all([
    client.from("profiles").select("full_name,self_reported_skills").eq("id", userId).single(), client.from("profile_languages").select("language").eq("user_id", userId), trackerAccess(client, userId).list(), readStatusEvents(client, userId)
  ]);
  if (profile.error || languages.error) throw new Error("Profile unavailable");
  const today = new Date().toISOString().slice(0, 10), skills: string[] = [...profile.data.self_reported_skills ?? [], ...languages.data.map(row => row.language)];
  const tracked = entries.map(toTracked);
  const applications = buildApplications(tracked, events, today);
  // The skill itself or one that shows it (Next.js shows React). A merely related skill does not count.
  const helpers = { covers: (skill: string) => { const link = linkSkill(skill, skills); return !!link && link.relation !== "related"; }, learnHref: learnHrefFor };
  const view = (practice: boolean) => summarise(applications.filter(item => item.job.practice === practice), tracked.filter(item => item.status === "Saved" && item.job.practice === practice), today, helpers, practice);
  return { name: profile.data.full_name as string, today, real: view(false), practice: view(true) };
}

export async function authorizeInsights(): Promise<InsightsAccess | null> {
  const session = await signedInClient();
  if (!session) return null;
  const { client, userId } = session;
  const setDates: InsightsAccess["setDates"] = async (jobId, dates) => {
    const { error } = await client.rpc("set_application_dates", { p_job_id: jobId, p_dates: dates });
    if (error?.code === "22023") return false;
    if (error) throw new Error("Dates unavailable");
    return true;
  };
  return {
    userId, setDates,
    async putBack(jobId, last) {
      const known = stepsBeforeRemoval(await readStatusEvents(client, userId, jobId));
      const steps = known.at(-1)?.stage === last.stage ? known : [{ ...last, eventId: null }];
      for (const { stage } of steps) {
        const { data, error } = await client.from("saved_jobs").update({ status: stage }).eq("user_id", userId).eq("job_id", jobId).select("job_id");
        if (error) throw new Error("Tracker unavailable");
        if (!data.length) return false;
      }
      // The database recorded these steps as happening now; give them their real days again.
      const written = (await readStatusEvents(client, userId, jobId)).slice(-steps.length);
      return setDates(jobId, written.map((event, index) => ({ id: event.id, on: steps[index].on ?? last.on })));
    },
    async leaveOut(jobId) {
      const { data, error } = await client.rpc("leave_out_application", { p_job_id: jobId });
      if (error) throw new Error("Tracker unavailable");
      return data === true;
    }
  };
}
