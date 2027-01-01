import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { profileFromRow } from "../account/schemas";
import { historyAccess } from "../profile-history-server";
import { formatHistoryPeriod } from "../profile-history-format";
import { readLearningSnapshot } from "../learning/server";
import { analyseCareers } from "../career-analysis/server";
import { readClaimsOverview } from "../claims/server";
import { chatProviderFromEnv } from "../ai/provider";
import type { AssistantData } from "./context";
import { trackerAccess } from "../tracker/server";

export const assistantProvider = () => chatProviderFromEnv(process.env);

/** The owner's data the assistant may use; each part is sent only if the user ticks it. */
export async function readAssistantData(client: SupabaseClient, userId: string): Promise<AssistantData> {
  const { data, error } = await client.from("profiles").select("full_name,headline,location,bio,education_summary,project_summary,self_reported_skills").eq("id", userId).single();
  if (error) throw new Error("Profile unavailable");
  const profile = profileFromRow(data);
  const [history, items, snapshot, saved] = await Promise.all([
    historyAccess(client, userId).readAll(),
    readClaimsOverview(client, userId, profile.skills).catch(() => []),
    readLearningSnapshot(client, userId).catch(() => null),
    trackerAccess(client, userId).list().catch(() => [])
  ]);
  const statusOf = new Map(items.filter(item => item.kind === "skill").map(item => [item.title.toLowerCase(), item.status]));
  const { ranked, detail } = await analyseCareers(client, userId, profile, snapshot, null);
  return {
    headline: profile.headline, location: profile.location, bio: profile.bio, project: profile.project, education_summary: profile.education,
    skills: profile.skills.map(name => ({ name, status: statusOf.get(name.toLowerCase()) ?? "self_declared" })),
    experience: history.experience.map(record => ({ role: record.role, company: record.company, years: formatHistoryPeriod(record) })),
    education: history.education.map(record => ({ degree: record.degree, institution: record.institution, years: formatHistoryPeriod(record) })),
    careers: ranked.slice(0, 3).map(career => ({ title: career.title, score: career.score, criticalDone: career.critical.done, criticalTotal: career.critical.total,
      ...(career.id === detail.id ? { gaps: detail.topics.filter(topic => topic.priority === "critical" && (topic.evidence === "none" || topic.evidence === "learning")).slice(0, 5).map(topic => topic.title) } : {}) })),
    jobs: saved.slice(0, 8).map(entry => ({ title: entry.job.title, company: entry.job.company, status: entry.status, skills: entry.job.skills }))
  };
}
