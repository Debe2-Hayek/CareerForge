import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { profileFromRow } from "../account/schemas";
import { analyseCareers } from "../career-analysis/server";
import { analyseFit } from "../cv-analysis/score";
import { jobInputFrom, readCandidate } from "../cv-analysis/server";
import { readMatcher, searchJobs } from "../jobs/search-server";
import { readJourney, readStrength } from "../journey-server";
import { formatHistoryPeriod } from "../profile-history-format";
import { historyAccess } from "../profile-history-server";
import { readLearningSnapshot } from "../learning/server";
import { readTaxonomy } from "../taxonomy/server";
import { trackerAccess } from "../tracker/server";
import type { TaskTools } from "./tasks";

/** What the assistant's tasks may read: the same functions the pages use, with the student's own session. Nothing here writes. */
export function taskTools(client: SupabaseClient, userId: string): TaskTools {
  const tracker = trackerAccess(client, userId);
  async function profile() {
    const { data, error } = await client.from("profiles").select("full_name,headline,location,bio,education_summary,project_summary,self_reported_skills").eq("id", userId).single();
    if (error) throw new Error("Profile unavailable");
    return profileFromRow(data);
  }
  const history = historyAccess(client, userId);
  const brief = ({ id, title, company }: { id: string; title: string; company: string }) => ({ id, title, company });
  return {
    profile,
    async history() {
      const { experience, education } = await history.readAll();
      return [...experience.map(item => ({ kind: "experience" as const, title: item.role, place: item.company, text: `${item.role} at ${item.company}, ${formatHistoryPeriod(item)}. ${item.description}` })),
        ...education.map(item => ({ kind: "education" as const, title: item.degree, place: item.institution, text: `${item.degree}, ${item.institution}, ${formatHistoryPeriod(item)}` }))];
    },
    strength: async () => (await readStrength(client, userId, await profile())).strength,
    skills: async () => (await profile()).skills,
    async jobs(filters) { const matcher = await readMatcher(client, userId); return { page: await searchJobs(client, { ...filters, source: "live" }, matcher, 5), seeker: matcher.seeker }; },
    savedJobs: async () => (await tracker.list()).map(entry => ({ ...brief(entry.job), status: entry.status })),
    async job(id) { const job = await tracker.job!(id); return job?.isActive ? brief(job) : null; },
    async gaps(careerId) {
      const [about, snapshot] = await Promise.all([profile(), readLearningSnapshot(client, userId).catch(() => null)]);
      const { detail } = await analyseCareers(client, userId, about, snapshot, careerId);
      return { id: detail.id, title: detail.title, roadmap: detail.roadmap, score: detail.score, gaps: detail.topics.filter(topic => topic.priority !== "optional" && topic.evidence === "none").sort((a, b) => Number(a.priority !== "critical") - Number(b.priority !== "critical")).map(({ title, href }) => ({ title, href })) };
    },
    async addedCareer(name) {
      const { careers } = await readTaxonomy(client), wanted = name.trim().toLowerCase();
      return careers.find(career => !career.roadmap && [career.title, ...career.titles].some(title => title.toLowerCase() === wanted))?.id ?? null;
    },
    async compare(jobId) {
      const [job, { candidate }] = await Promise.all([tracker.job!(jobId), readCandidate(client, userId)]);
      return job ? analyseFit(jobInputFrom(job), candidate) : null;
    },
    async nextStep() { const [about, saved] = await Promise.all([profile(), tracker.list()]); return (await readJourney(client, userId, about, saved))?.path.action ?? null; },
    async learning() {
      const { enrollments, progress } = await readLearningSnapshot(client, userId);
      return { started: enrollments.map(item => item.courseId), topics: Object.fromEntries(Object.entries(progress).map(([id, item]) => [id, item.topics])) };
    }
  };
}
