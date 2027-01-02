import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { claimStatusInfo } from "@/lib/claims/model";
import { experienceYears } from "@/lib/cv-analysis/score";
import { readCandidate } from "@/lib/cv-analysis/server";
import { isCurrentListing } from "@/lib/jobs/display";
import { languageRowSchema, levelLabel } from "@/lib/languages";
import { readLearningSnapshot } from "@/lib/learning/server";
import { formatHistoryPeriod } from "@/lib/profile-history-format";
import { historyAccess } from "@/lib/profile-history-server";
import { getRoadmap } from "@/lib/roadmaps/catalog";
import { trackerAccess } from "@/lib/tracker/server";
import type { CatalogJob, TrackerEntry } from "@/lib/tracker/schemas";
import type { Channel } from "@/lib/application-insights/channels";
import { readChannels, readStepDates } from "@/lib/application-insights/server";
import { matchSkills } from "@/lib/demo-workspace";
import { readCheckableSkills } from "@/lib/skill-checks";
import { siteStatusSchema, type BuilderState } from "@/lib/portfolio-site";
import { cvPeriod } from "@/lib/cv-from-profile";
import { askedSkills } from "@/lib/jobs/asked-skills";
import { publicOrigin } from "@/lib/public-origin";
import { learnSkill } from "@/lib/taxonomy/model";
import { detectSkills } from "@/lib/jobs/text-signals";
import { readOwnTrustPage } from "@/lib/trust-page-server";
import { cvFromProfile, ownCv, withCv } from "./cv-source";
import type { AgentAccess } from "./handlers";
import type { AgentHistoryEvent, AgentRules, FormProfile, Submission } from "./sending";
import { readFormProfile, readHistory, readRules, readSubmissions } from "./sending-server";
import { agentRunSchema, runStatusSchema, type AgentFact, type AgentRun, type CvProof, type RunStatus } from "./model";

const columns = "job_id,status,state,updated_at";
const runFrom = (row: { job_id: string; status: string; state: unknown; updated_at: string }): AgentRun | null => {
  const run = agentRunSchema.safeParse({ jobId: row.job_id, status: row.status, state: row.state, updatedAt: row.updated_at });
  return run.success ? run.data : null;
};

/** What is written for which job, without the texts: enough for the list of jobs. */
export type Written = { jobId: string; status: RunStatus; title: string; company: string };
export async function readWritten(client: SupabaseClient): Promise<Written[]> {
  const { data, error } = await client.from("application_packages").select("job_id,status,title:state->job->>title,company:state->job->>company").order("updated_at", { ascending: false }).limit(500);
  if (error) throw new Error("Prepared applications unavailable");
  return (data ?? []).flatMap(row => { const status = runStatusSchema.safeParse(row.status); return status.success ? [{ jobId: row.job_id as string, status: status.data, title: String(row.title ?? "A job"), company: String(row.company ?? "") }] : []; });
}

/** The CV as it is saved in CV & Portfolio. */
async function readDraft(client: SupabaseClient): Promise<BuilderState | null> {
  const { data, error } = await client.rpc("get_portfolio_site");
  if (error) throw new Error("CV unavailable");
  const site = siteStatusSchema.safeParse(data);
  return site.success ? site.data.draft : null;
}

/** What the student may add to a CV as proof. Nothing is offered that an employer could not open. */
export async function readProof(client: SupabaseClient, userId: string): Promise<CvProof> {
  const [site, trust, origin] = await Promise.all([client.rpc("get_portfolio_site"), readOwnTrustPage(client, userId), publicOrigin()]);
  const live = siteStatusSchema.safeParse(site.data);
  return {
    portfolio: live.success && live.data.isPublic && live.data.slug ? `${origin}/p/${live.data.slug}` : null,
    skills: trust.facts.skills.map(item => item.skill), page: trust.state.slug ? `${origin}/v/${trust.state.slug}` : null
  };
}

/** Reads the owner's profile and CV and never writes to it (helper/AGENTS.md). Name and contact details are not facts for the AI. */
export function agentAccess(client: SupabaseClient, userId: string): Omit<AgentAccess, "runs"> {
  const tracker = trackerAccess(client, userId);
  return {
    async job(id) {
      const [job, saved] = await Promise.all([tracker.job!(id), client.from("saved_jobs").select("status").eq("user_id", userId).eq("job_id", id).maybeSingle()]);
      if (saved.error) throw new Error("Tracker unavailable");
      return job && {
        id: job.id, title: job.title, company: job.company, skills: job.skills, description: job.description, experienceLevel: job.level ?? null,
        demo: job.isFictional, applyUrl: job.applyUrl ?? job.sourceUrl, open: isCurrentListing(job), trackerStatus: saved.data?.status ?? null
      };
    },
    async employerPageOnly(id) {
      const job = await tracker.job!(id);
      if (!job) return false;
      const { data, error } = await client.from("job_sources").select("tier").eq("source", job.source).maybeSingle();
      if (error) throw new Error("Job sources unavailable");
      return data?.tier === 3;
    },
    async applicant() {
      const [{ candidate, name }, history, languages, snapshot, about, draft, user] = await Promise.all([
        readCandidate(client, userId), historyAccess(client, userId).readAll(),
        client.from("profile_languages").select("id,language,level,test,score,test_date,revision").eq("user_id", userId),
        readLearningSnapshot(client, userId).catch(() => null),
        client.from("profiles").select("bio,location").eq("id", userId).single(), readDraft(client), client.auth.getUser()
      ]);
      const facts: Omit<AgentFact, "id">[] = [];
      const add = (kind: AgentFact["kind"], text: string) => { const value = text.replace(/\s+/g, " ").trim().slice(0, 900); if (value) facts.push({ kind, text: value }); };
      const bio = typeof about.data?.bio === "string" ? about.data.bio : "";
      if (candidate.headline || bio) add("about", [candidate.headline, bio].filter(Boolean).join(". "));
      for (const item of history.experience) add("experience", `${item.role} at ${item.company}, ${formatHistoryPeriod(item)}. ${item.description}`);
      const years = experienceYears(candidate.experience);
      if (years >= 1) add("experience", `Total work experience: ${Math.floor(years)} ${Math.floor(years) === 1 ? "year" : "years"}.`);
      for (const item of history.education) add("education", `${item.degree}, ${item.institution}, ${formatHistoryPeriod(item)}.`);
      if (candidate.project) add("project", `Project: ${candidate.project}`);
      for (const [roadmapId, progress] of Object.entries(snapshot?.progress ?? {})) for (const [projectId, state] of Object.entries(progress.projects)) {
        const project = state.state === "completed" ? getRoadmap(roadmapId)?.projects.find(item => item.id === projectId) : null;
        if (project) add("project", `Built a project: ${project.title}. ${project.summary}${project.skills.length ? ` Uses ${project.skills.join(", ")}.` : ""}`);
      }
      for (const skill of candidate.skills) add("skill", `Skill: ${skill.name} (${claimStatusInfo[skill.status].label})`);
      for (const row of languages.data ?? []) { const item = languageRowSchema.safeParse(row); if (item.success) add("language", `Language: ${item.data.language}, ${levelLabel(item.data.level)}`); }
      const own = ownCv(draft);
      if (own) return { ...withCv(own, { candidate, facts }), cv: own };
      const spoken = (languages.data ?? []).flatMap(row => { const item = languageRowSchema.safeParse(row); return item.success ? [`${item.data.language} (${levelLabel(item.data.level)})`] : []; });
      return { candidate, facts, cv: cvFromProfile({
        name, email: user.data.user?.email ?? "", location: about.data?.location ?? "", headline: candidate.headline, bio, project: candidate.project, skills: candidate.skills.map(skill => skill.name), languages: spoken,
        experience: history.experience.map(item => ({ role: item.role, company: item.company, period: cvPeriod(item), description: item.description })),
        education: history.education.map(item => ({ degree: item.degree, institution: item.institution, period: cvPeriod(item) }))
      }) };
    },
    async read(jobId) {
      const { data, error } = await client.from("application_packages").select(columns).eq("job_id", jobId).maybeSingle();
      if (error) throw new Error("Prepared application unavailable");
      return data ? runFrom(data) : null;
    },
    proof: () => readProof(client, userId),
    async rules() { return readRules(client); },
    async locked(jobId) {
      const { data, error } = await client.from("application_submissions").select("id").eq("job_id", jobId).in("status", ["sending", "sent"]).limit(1);
      if (error) throw new Error("Submissions unavailable");
      return data.length > 0;
    },
    async save(jobId, status, state) {
      const { error } = await client.rpc("save_application_package", { p_job_id: jobId, p_status: status, p_state: state });
      if (error) throw new Error("Prepared application not saved");
    },
    async remove(jobId) {
      const { error } = await client.rpc("save_application_package", { p_job_id: jobId, p_status: null, p_state: null });
      if (error) throw new Error("Prepared application not removed");
    },
    async track(jobId) { await tracker.save(jobId); }
  };
}

/** How the student's CV looks; the text comes from the prepared application. */
export type CvLook = Omit<BuilderState, "data" | "notes">;
export type ApplicationJob = { id: string; title: string; company: string; initials: string; color: string; location: string; demo: boolean; closed: boolean; mode: string; type: string; applyUrl: string | null; /** Where to send the CV, for a job that asks for it by email. */ applyEmail: string | null; /** The student added it and may edit it. */ own: boolean };
export type JobPageData = {
  name: string; look: CvLook; /** False when the CV was put together from the profile. */ hasCv: boolean;
  job: ApplicationJob; /** The listing with its text; null when it is gone and only the written application is left. */ listing: CatalogJob | null; /** Skills of this job the person has. */ owned: string[];
  /** Skills with a check. */ checks: string[]; /** What the job asks for and the person does not have, with a free way to learn it. */ learn: { skill: string; href: string | null }[]; proof: CvProof;
  entry: TrackerEntry | null; /** The day the application reached its present status. */ dates: Awaited<ReturnType<typeof readStepDates>>;
  /** How the student applied, when they said so. */ channel: Channel | null;
  run: AgentRun | null; submission: Submission | null; /** Only this job's history. */ history: AgentHistoryEvent[]; rules: AgentRules; form: FormProfile;
  /** An admin decided that applications for this job's source happen on the employer's page alone. */ employerOnly: boolean;
};

/** Everything about one job of this person. Null when neither the job nor anything written for it exists. */
export async function readJobPage(client: SupabaseClient, userId: string, jobId: string): Promise<JobPageData | null> {
  const tracker = trackerAccess(client, userId), agent = agentAccess(client, userId);
  const [listing, entries, run, form, rules, history, submissions, draft, employerOnly, profile, checks, ways, proof] = await Promise.all([
    tracker.job!(jobId), tracker.list(), agent.read(jobId), readFormProfile(client, userId), readRules(client), readHistory(client, jobId), readSubmissions(client, jobId),
    readDraft(client).catch(() => null), agent.employerPageOnly!(jobId), client.from("profiles").select("self_reported_skills").eq("id", userId).single(), readCheckableSkills(client).catch(() => []), readChannels(client, userId, jobId),
    readProof(client, userId).catch((): CvProof => ({ portfolio: null, skills: [], page: null }))
  ]);
  if (!listing && !run) return null;
  const entry = entries.find(item => item.jobId === jobId) ?? null, own = ownCv(draft) ? draft : null, skills: string[] = profile.data?.self_reported_skills ?? [];
  const job: ApplicationJob = listing ? { id: listing.id, title: listing.title, company: listing.company, initials: listing.initials, color: listing.color, location: listing.location, demo: listing.isFictional, closed: !isCurrentListing(listing), mode: listing.mode, type: listing.type, applyUrl: listing.applyUrl ?? listing.sourceUrl, applyEmail: listing.applyEmail ?? null, own: listing.source === "own" }
    : { id: jobId, title: run!.state.job.title, company: run!.state.job.company, initials: run!.state.job.company.slice(0, 2).toUpperCase(), color: "", location: "", demo: run!.state.job.demo, closed: true, mode: "", type: "", applyUrl: run!.state.job.applyUrl, applyEmail: null, own: false };
  const look: CvLook = own ? { theme: own.theme, custom: own.custom, mode: own.mode, photo: own.photo, cvPhoto: own.cvPhoto, plainPhoto: own.plainPhoto, cvStyle: own.cvStyle } : { theme: "indigo", custom: null, mode: "light", photo: null, cvPhoto: false, plainPhoto: false, cvStyle: "ats" };
  const asks = listing ? askedSkills(listing.skills.length ? listing.skills : detectSkills(listing.title, listing.description), listing.title) : [];
  return {
    name: form.name, look, hasCv: own !== null, job, listing, owned: listing?.skills.filter(skill => matchSkills(skills, [skill]).score) ?? [], checks, entry, proof,
    learn: asks.filter(skill => !matchSkills(skills, [skill]).score).slice(0, 8).map(skill => ({ skill, href: learnSkill(skill) })),
    dates: entry ? await readStepDates(client, userId, [entry]).catch(() => ({})) : {}, channel: ways.get(jobId) ?? null, run, submission: submissions[0] ?? null, history, rules, form, employerOnly
  };
}
