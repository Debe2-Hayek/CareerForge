import { z } from "zod";
import type { ApplicationStatus } from "@/lib/demo-workspace";
import { statuses } from "@/lib/demo-workspace";
import { jobIdSchema } from "@/lib/tracker/schemas";
import { channelKeys, channels, throughSomeone, type Channel } from "./channels";

/*
 * What a student's own applications show. Plain counting, no AI: the same history always gives the same page.
 * The rules, in one place:
 *  - An application counts from "Applied" on. Moving back to an earlier status is a correction and undoes the later steps.
 *  - Setting a job back to "Saved" means it was not sent, so it stops counting.
 *  - A job removed from the tracker after applying still counts: dropping refusals would flatter the numbers.
 *  - Rates use only applications that were answered or have waited two weeks. Newer ones have not had their chance yet.
 */
export const WAIT_DAYS = 14;
/** The fewest applications on each side before two groups are compared. */
export const GROUP_MIN = 5;
const DAY = 86_400_000;

export type InsightJob = { title: string; company: string; practice: boolean; mode: string | null; region: string | null; skills: string[]; open: boolean; expiresAt: string | null };
export type TrackedJob = { jobId: string; status: ApplicationStatus; savedAt: string; job: InsightJob };
export type StatusEvent = { id: number; jobId: string; to: ApplicationStatus; title: string; company: string; practice: boolean | null; mode: string | null; region: string | null; happenedOn: string | null; createdAt: string };
type Stage = Exclude<ApplicationStatus, "Saved">;
/** `on` is a calendar day (YYYY-MM-DD), or null when CareerForge never saw the step happen. */
export type Step = { stage: Stage; on: string | null; eventId: number | null };
export type Application = { jobId: string; job: InsightJob; steps: Step[]; removed: boolean; reached: "Applied" | "Interview" | "Offer"; refused: boolean; answered: boolean; appliedOn: string | null; answeredOn: string | null; waitingDays: number | null; /** How it was sent, when the student said so. */ channel: Channel | null };

const rank: Record<ApplicationStatus, number> = { Saved: 0, Applied: 1, Interview: 2, Offer: 3, Rejected: 4 };
export const dayOf = (iso: string) => iso.slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.max(0, Math.round((Date.parse(dayOf(to)) - Date.parse(dayOf(from))) / DAY));

/** The steps that still stand after one more change. */
export function applyStatus(steps: Step[], to: ApplicationStatus, on: string | null, eventId: number | null): Step[] {
  if (to === "Saved") return [];
  const kept = steps.filter(step => rank[step.stage] < rank[to] || step.stage === to);
  return kept.some(step => step.stage === to) ? kept : [...kept, { stage: to, on, eventId }];
}

/** The steps one job had before it was removed and saved again: what Undo brings back. `events` are that job's, the new save included. */
export function stepsBeforeRemoval(events: StatusEvent[]): Step[] {
  const sorted = [...events].sort((a, b) => a.id - b.id);
  return sorted.slice(0, Math.max(0, sorted.findLastIndex(event => event.to === "Saved")))
    .reduce<Step[]>((steps, event) => applyStatus(steps, event.to, event.happenedOn ?? dayOf(event.createdAt), event.id), []);
}

export function buildApplications(tracked: TrackedJob[], events: StatusEvent[], today: string, ways: ReadonlyMap<string, Channel> = new Map()): Application[] {
  const inTracker = new Map(tracked.map(item => [item.jobId, item]));
  const found = new Map<string, { steps: Step[]; job: InsightJob }>();
  for (const event of [...events].sort((a, b) => a.id - b.id)) {
    const known = inTracker.get(event.jobId)?.job;
    const job = known ?? { title: event.title, company: event.company, practice: event.practice ?? /^\d+$/.test(event.jobId), mode: event.mode, region: event.region, skills: [], open: false, expiresAt: null };
    found.set(event.jobId, { job, steps: applyStatus(found.get(event.jobId)?.steps ?? [], event.to, event.happenedOn ?? dayOf(event.createdAt), event.id) });
  }
  // Jobs tracked before the history began: the present status is known, the day is not.
  for (const item of tracked) {
    const seen = found.get(item.jobId), last = seen?.steps.at(-1)?.stage ?? "Saved";
    if (!seen || last !== item.status) found.set(item.jobId, { job: item.job, steps: applyStatus(seen?.steps ?? [], item.status, null, null) });
  }
  return [...found].flatMap(([jobId, { steps, job }]) => {
    if (!steps.length) return [];
    const has = (stage: Stage) => steps.some(step => step.stage === stage);
    const applied = steps.find(step => step.stage === "Applied"), answer = steps.find(step => step.stage !== "Applied");
    const appliedOn = applied?.on ?? null;
    return [{
      jobId, job, steps, removed: !inTracker.has(jobId), reached: has("Offer") ? "Offer" : has("Interview") ? "Interview" : "Applied", refused: has("Rejected"),
      answered: !!answer, appliedOn, answeredOn: answer?.on ?? null, waitingDays: answer ? null : appliedOn ? daysBetween(appliedOn, today) : null,
      channel: ways.get(jobId) ?? null
    } satisfies Application];
  }).sort((a, b) => (b.steps.at(-1)!.on ?? "").localeCompare(a.steps.at(-1)!.on ?? "") || a.job.title.localeCompare(b.job.title));
}

/** Answered, or waited long enough that silence says something. An unknown date is not called silence. */
export const hadItsChance = (item: Application) => item.answered || (item.waitingDays ?? 0) >= WAIT_DAYS;

/** The range the real rate probably lies in (95% Wilson interval), in whole percent. */
export function likelyRange(hits: number, total: number): [number, number] | null {
  if (!total) return null;
  const z = 1.96, p = hits / total, base = 1 + z * z / total;
  const middle = (p + z * z / (2 * total)) / base, half = z * Math.sqrt(p * (1 - p) / total + z * z / (4 * total * total)) / base;
  return [Math.round(Math.max(0, middle - half) * 100), Math.round(Math.min(1, middle + half) * 100)];
}

/** Fisher's exact test, both sides: how often chance alone gives a difference at least this large. Right for small groups. */
export function chance(hitsA: number, totalA: number, hitsB: number, totalB: number): number {
  const hits = hitsA + hitsB, all = totalA + totalB;
  const logs = [0]; for (let i = 1; i <= all; i++) logs.push(logs[i - 1] + Math.log(i));
  const choose = (n: number, k: number) => logs[n] - logs[k] - logs[n - k];
  const probability = (a: number) => Math.exp(choose(totalA, a) + choose(totalB, hits - a) - choose(all, hits));
  const seen = probability(hitsA);
  let sum = 0;
  for (let a = Math.max(0, hits - totalB); a <= Math.min(hits, totalA); a++) { const p = probability(a); if (p <= seen * (1 + 1e-9)) sum += p; }
  return Math.min(1, sum);
}

export type Group = { label: string; hits: number; total: number };
export type Comparison = { id: string; title: string; groups: [Group, Group]; /** Null until both groups are large enough. */ clear: boolean | null; /** The two groups in more detail. */ parts?: Group[] };

function median(values: number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b), middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

export type Tip = { id: string; title: string; text: string; href: string; action: string };
export type Insights = ReturnType<typeof summarise>;
type Helpers = { /** The profile's skills cover this one. */ covers: (skill: string) => boolean; learnHref: (skill: string) => string | null };

export function summarise(applications: Application[], saved: TrackedJob[], today: string, { covers, learnHref }: Helpers, practice = false) {
  const ready = applications.filter(hadItsChance), answered = applications.filter(item => item.answered);
  const interviewed = applications.filter(item => item.reached !== "Applied"), offers = applications.filter(item => item.reached === "Offer");
  const waiting = applications.filter(item => !item.answered).sort((a, b) => (b.waitingDays ?? -1) - (a.waitingDays ?? -1));
  const overdue = waiting.filter(item => (item.waitingDays ?? 0) >= WAIT_DAYS);
  const replyDays = answered.flatMap(item => item.appliedOn && item.answeredOn ? [daysBetween(item.appliedOn, item.answeredOn)] : []);

  const stages = (["Applied", "Interview", "Offer"] as const).map(stage => {
    const here = applications.filter(item => rank[item.reached] >= rank[stage]), stopped = here.filter(item => item.reached === stage && item.refused);
    return { stage, count: here.length, refused: stopped.length, open: here.filter(item => item.reached === stage && !item.refused).length };
  });

  // What the jobs without an interview asked for and the profile does not show.
  const without = ready.filter(item => item.reached === "Applied" && item.job.skills.length);
  const gaps = new Map<string, number>();
  for (const item of without) for (const skill of new Set(item.job.skills)) if (!covers(skill)) gaps.set(skill, (gaps.get(skill) ?? 0) + 1);
  const missing = [...gaps].map(([skill, jobs]) => ({ skill, jobs, href: learnHref(skill) })).filter(gap => gap.jobs >= 2).sort((a, b) => b.jobs - a.jobs || a.skill.localeCompare(b.skill)).slice(0, 5);

  const group = (label: string, items: Application[]): Group => ({ label, hits: items.filter(item => item.reached !== "Applied").length, total: items.length });
  const split = (id: string, title: string, pool: Application[], test: (item: Application) => boolean, yes: string, no: string): Comparison => {
    return { id, title, groups: [group(yes, pool.filter(test)), group(no, pool.filter(item => !test(item)))], clear: null };
  };
  const known = ready.filter(item => item.channel);
  const comparisons: Comparison[] = [
    split("skills", "Jobs that match your skills", ready.filter(item => item.job.skills.length), item => item.job.skills.filter(covers).length * 2 >= item.job.skills.length, "You have half the skills or more", "You have fewer than half"),
    split("mode", "Remote or not", ready.filter(item => item.job.mode && item.job.mode !== "Not specified"), item => item.job.mode === "Remote", "Remote", "On-site or hybrid"),
    split("place", "Lebanon or elsewhere", ready.filter(item => item.job.region), item => item.job.region === "lebanon", "Lebanon", "Everywhere else"),
    { ...split("way", "How you applied", known, item => throughSomeone(item.channel!), "Through someone", "On your own"), parts: channelKeys.map(key => group(channels[key], known.filter(item => item.channel === key))).filter(part => part.total) }
  ].filter(item => item.parts ? item.groups.some(side => side.total > 0) : item.groups.every(side => side.total > 0));
  const testable = comparisons.filter(item => item.groups.every(side => side.total >= GROUP_MIN));
  // Looking at several differences makes a lucky one likelier, so each has to be clearer (Bonferroni).
  for (const item of testable) item.clear = chance(item.groups[0].hits, item.groups[0].total, item.groups[1].hits, item.groups[1].total) * testable.length < 0.05;

  const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const tips: Tip[] = [];
  const openSaved = saved.filter(item => item.job.open).sort((a, b) => (a.job.expiresAt ?? "9").localeCompare(b.job.expiresAt ?? "9") || a.savedAt.localeCompare(b.savedAt));
  const noInterview = ready.filter(item => item.reached === "Applied").length;
  if (overdue.length && !practice) tips.push({ id: "follow", title: `Follow up with ${count(overdue.length, "employer")}`, text: `${overdue.length === 1 ? "It has" : "They have"} been silent for two weeks or more. A short, polite message is normal.`, href: "/applications", action: "See who and copy a message" });
  const way = comparisons.find(item => item.id === "way"), [someone, alone] = way?.groups ?? [];
  if (way?.clear && someone && alone) {
    const people = someone.hits / someone.total > alone.hits / alone.total, text = `Through someone, ${someone.hits} of ${someone.total} led to an interview. On your own, ${alone.hits} of ${alone.total}.`;
    tips.push(people ? { id: "way", title: "Keep going through people", text: `${text} For the next job, first look for somebody who knows the company.`, href: "/jobs", action: "Find the next job" }
      : { id: "way", title: "Keep applying on your own", text: `${text} You don’t need to wait for a contact.`, href: "/jobs", action: "Find the next job" });
  }
  if (ready.length >= GROUP_MIN && noInterview / ready.length >= .8) tips.push({ id: "cv", title: "Work on the first step", text: `${noInterview} of ${ready.length} applications stopped before an interview. At this point employers have mostly seen your CV, so check it against a job before sending the next one.`, href: "/cv-analysis", action: "Check my CV" });
  if (someone && alone && alone.total >= GROUP_MIN && !someone.total && alone.hits / alone.total <= .2 && !practice) tips.push({ id: "person", title: "Ask a person before you apply", text: `The ${alone.total} applications you told us about were sent on your own, and ${alone.hits || "none"} led to an interview. People who were recommended are hired more often. Ask a teacher, a graduate or your career office if they know someone there.`, href: "/jobs", action: "Choose a job to ask about" });
  if (interviewed.length >= 3 && !offers.length) tips.push({ id: "interview", title: "Practise interviews", text: `Your CV works: ${count(interviewed.length, "interview")}. None has become an offer yet, so practise answers aloud.`, href: "/career-assistant", action: "Practise with the assistant" });
  // Only a skill CareerForge can teach; the others are listed lower on the page.
  const teachable = missing.find(gap => gap.href);
  if (teachable?.href) tips.push({ id: "skill", title: `Learn ${teachable.skill}`, text: `${teachable.jobs} of the ${without.length} jobs that did not lead to an interview asked for it, and your profile does not show it.`, href: teachable.href, action: "Open the free roadmap" });
  if (openSaved[0]) {
    const soon = openSaved.filter(item => item.job.expiresAt && daysBetween(today, item.job.expiresAt) <= 7).length;
    tips.push({ id: "saved", title: `Decide on ${count(openSaved.length, "saved job")}`, text: `${soon ? `${count(soon, "listing ends", "listings end")} within a week. ` : ""}Start with ${openSaved[0].job.title} at ${openSaved[0].job.company}.`, href: `/applications/${encodeURIComponent(openSaved[0].jobId)}`, action: "Write my application" });
  }
  if (!tips.length) tips.push({ id: "find", title: applications.length ? "Keep going" : "Find a job to apply for", text: applications.length ? "Nothing needs your attention today. More applications will make these numbers clearer." : "Save a job you like, apply, then mark it as Applied in My jobs.", href: "/jobs", action: "Find opportunities" });

  const readyAnswered = ready.filter(item => item.answered).length, readyInterviewed = ready.filter(item => item.reached !== "Applied").length;
  return {
    applications, stages, waiting, missing, comparisons, tips: tips.slice(0, 3), lesson: lessonOf(tips, today), saved: saved.length,
    ready: ready.length, tooNew: applications.length - ready.length, answered: readyAnswered, interviewed: readyInterviewed, replyRange: likelyRange(readyAnswered, ready.length),
    medianReplyDays: median(replyDays), replyCount: replyDays.length, week: practice ? null : weekText(applications, today),
    /** Nobody said yet how these were sent; the newest first. */ unsaid: practice ? [] : applications.filter(item => !item.channel).map(item => ({ jobId: item.jobId, title: `${item.job.title}, ${item.job.company}` }))
  };
}

/** Monday of the week a day is in. */
export function weekStart(day: string): string {
  const date = new Date(`${dayOf(day)}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
  return dayOf(date.toISOString());
}
const addDays = (day: string, days: number) => dayOf(new Date(Date.parse(`${day}T12:00:00Z`) + days * DAY).toISOString());

/** The week so far in one sentence, counted from the same days as everything else. Null before the first application. */
export function weekText(applications: Application[], today: string): string | null {
  if (!applications.length) return null;
  const monday = weekStart(today), before = addDays(monday, -7);
  const within = (day: string | null, from: string, to: string) => !!day && day >= from && day < to;
  const sent = (from: string, to: string) => applications.filter(item => within(item.appliedOn, from, to)).length;
  const now = sent(monday, "9"), last = sent(before, monday), steps = applications.flatMap(item => item.steps).filter(step => within(step.on, monday, "9"));
  const offers = steps.filter(step => step.stage === "Offer").length, interviews = steps.filter(step => step.stage === "Interview").length, no = steps.filter(step => step.stage === "Rejected").length;
  const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
  const got = [offers && count(offers, "offer"), interviews && count(interviews, "interview"), no && `${no} no`].filter(Boolean);
  const list = got.length > 1 ? `${got.slice(0, -1).join(", ")} and ${got.at(-1)}` : got[0];
  if (now) return `You sent ${count(now, "application")}${list ? ` and got ${list}` : ""}.`;
  if (list) return `You got ${list}.`;
  return last ? `Nothing sent yet. Last week you sent ${last}.` : "Nothing sent yet. One good application is a good start.";
}

const LESSONS = new Set(["cv", "person", "interview", "skill"]);
/** What the results teach, apart from single jobs. A clear result comes first; otherwise each week brings the next one. */
function lessonOf(tips: Tip[], today: string): Tip | null {
  const clear = tips.find(tip => tip.id === "way"), rest = tips.filter(tip => LESSONS.has(tip.id));
  return clear ?? rest[Math.floor(Date.parse(`${weekStart(today)}T12:00:00Z`) / (7 * DAY)) % rest.length] ?? null;
}

/** A ready follow-up message made only from what the tracker knows. */
export function followUpMessage(item: Pick<Application, "job" | "appliedOn">, name: string): string {
  const when = item.appliedOn ? ` on ${longDate(item.appliedOn)}` : "";
  return `Hello,\n\nI applied for the ${item.job.title} position at ${item.job.company}${when} and I am still very interested. Could you tell me whether the position is still open, and whether you need anything else from me?\n\nThank you for your time,\n${name || "[Your name]"}`;
}
export const longDate = (day: string) => new Date(`${dayOf(day)}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

const daySchema = z.iso.date();
export const datesSchema = z.object({ jobId: jobIdSchema, dates: z.array(z.object({ id: z.number().int().positive(), on: daySchema }).strict()).min(1).max(10) }).strict()
  .refine(value => new Set(value.dates.map(date => date.id)).size === value.dates.length);
export const putBackSchema = z.object({ jobId: jobIdSchema, status: z.enum(statuses).exclude(["Saved"]), on: daySchema }).strict();
export const channelSchema = z.object({ jobId: jobIdSchema, channel: z.enum(channelKeys).nullable() }).strict();
export const leaveOutSchema = z.object({ jobId: jobIdSchema }).strict();
const text = (max: number) => z.string().max(max).nullish().catch(null);
export const eventRowSchema = z.object({
  id: z.number(), job_id: jobIdSchema, created_at: z.string(), happened_on: daySchema.nullable(),
  detail: z.object({ to: z.enum(statuses), title: text(500), company: text(500), practice: z.boolean().nullish(), mode: text(60), region: text(60) })
}).transform((row): StatusEvent => ({ id: row.id, jobId: row.job_id, to: row.detail.to, title: row.detail.title || "A job", company: row.detail.company || "Unknown company", practice: row.detail.practice ?? null, mode: row.detail.mode ?? null, region: row.detail.region ?? null, happenedOn: row.happened_on, createdAt: row.created_at }));
