import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { signedInClient } from "@/lib/cv-analysis/server";
import { isCurrentListing } from "@/lib/jobs/display";
import { learnHrefFor } from "@/lib/skill-check-links";
import { linkSkill } from "@/lib/skill-match";
import { trackerAccess } from "@/lib/tracker/server";
import type { InsightsAccess } from "./handlers";
import { buildApplications, eventRowSchema, summarise, type StatusEvent, type TrackedJob } from "./model";

/** Every status change, oldest first. The database returns at most 1,000 rows at a time. */
async function readStatusEvents(client: SupabaseClient, userId: string): Promise<StatusEvent[]> {
  const events: StatusEvent[] = [];
  for (let after = 0; ;) {
    const { data, error } = await client.from("application_events").select("id,job_id,detail,created_at,happened_on").eq("user_id", userId).eq("kind", "status").gt("id", after).order("id").limit(1000);
    if (error) throw new Error("History unavailable");
    for (const row of data) { const event = eventRowSchema.safeParse(row); if (event.success) events.push(event.data); }
    if (data.length < 1000) return events;
    after = data[data.length - 1].id;
  }
}

export async function readInsights(client: SupabaseClient, userId: string) {
  const [profile, languages, entries, events] = await Promise.all([
    client.from("profiles").select("full_name,self_reported_skills").eq("id", userId).single(), client.from("profile_languages").select("language").eq("user_id", userId), trackerAccess(client, userId).list(), readStatusEvents(client, userId)
  ]);
  if (profile.error || languages.error) throw new Error("Profile unavailable");
  const today = new Date().toISOString().slice(0, 10), skills: string[] = [...profile.data.self_reported_skills ?? [], ...languages.data.map(row => row.language)];
  const tracked: TrackedJob[] = entries.map(({ jobId, status, createdAt, job }) => ({
    jobId, status, savedAt: createdAt, job: { title: job.title, company: job.company, practice: job.isFictional, mode: job.mode, region: job.region, skills: job.skills, open: isCurrentListing(job), expiresAt: job.expiresAt }
  }));
  const applications = buildApplications(tracked, events, today);
  // The skill itself or one that shows it (Next.js shows React). A merely related skill does not count.
  const helpers = { covers: (skill: string) => { const link = linkSkill(skill, skills); return !!link && link.relation !== "related"; }, learnHref: learnHrefFor };
  const view = (practice: boolean) => summarise(applications.filter(item => item.job.practice === practice), tracked.filter(item => item.status === "Saved" && item.job.practice === practice), today, helpers, practice);
  return { name: profile.data.full_name as string, today, real: view(false), practice: view(true) };
}

export async function authorizeInsights(): Promise<InsightsAccess | null> {
  const session = await signedInClient();
  if (!session) return null;
  return {
    userId: session.userId,
    async setDates(jobId, dates) {
      const { error } = await session.client.rpc("set_application_dates", { p_job_id: jobId, p_dates: dates });
      if (error?.code === "22023") return false;
      if (error) throw new Error("Dates unavailable");
      return true;
    },
    async leaveOut(jobId) {
      const { data, error } = await session.client.rpc("leave_out_application", { p_job_id: jobId });
      if (error) throw new Error("Tracker unavailable");
      return data === true;
    }
  };
}
