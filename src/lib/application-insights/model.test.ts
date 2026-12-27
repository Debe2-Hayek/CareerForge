import assert from "node:assert/strict";
import test from "node:test";
import type { ApplicationStatus } from "@/lib/demo-workspace";
import { insightsHandlers, type InsightsAccess } from "./handlers";
import { applyStatus, buildApplications, chance, eventRowSchema, followUpMessage, likelyRange, stepsBeforeRemoval, summarise, type InsightJob, type StatusEvent, type Step, type TrackedJob } from "./model";

const today = "2027-02-01";
const job = (over: Partial<InsightJob> = {}): InsightJob => ({ title: "Backend Developer", company: "Cedar", practice: false, mode: "Remote", region: "lebanon", skills: ["Python", "Docker"], open: true, expiresAt: null, ...over });
let nextId = 1;
/** One tracked job with its dated history: ["Applied", "2027-01-01"], … */
function story(id: string, changes: [ApplicationStatus, string][], over: Partial<InsightJob> = {}): { tracked: TrackedJob; events: StatusEvent[] } {
  const details = job(over);
  return {
    tracked: { jobId: id, status: changes.at(-1)![0], savedAt: `${changes[0][1]}T08:00:00Z`, job: details },
    events: changes.map(([to, on]) => ({ id: nextId++, jobId: id, to, title: details.title, company: details.company, practice: details.practice, mode: details.mode, region: details.region, happenedOn: null, createdAt: `${on}T10:00:00Z` }))
  };
}
const helpers = { covers: (skill: string) => skill === "Python", learnHref: (skill: string) => `/learning-roadmap/${skill.toLowerCase()}` };
const run = (stories: ReturnType<typeof story>[], practice = false) => {
  const tracked = stories.map(item => item.tracked);
  return summarise(buildApplications(tracked, stories.flatMap(item => item.events), today), tracked.filter(item => item.status === "Saved"), today, helpers, practice);
};

test("a correction undoes the later steps, and Saved means it was never sent", () => {
  const go = (...changes: ApplicationStatus[]) => changes.reduce<Step[]>((steps, to, i) => applyStatus(steps, to, `2027-01-0${i + 1}`, i + 1), []).map(step => `${step.stage}:${step.eventId}`);
  assert.deepEqual(go("Saved", "Applied", "Interview", "Rejected"), ["Applied:2", "Interview:3", "Rejected:4"]);
  assert.deepEqual(go("Applied", "Rejected", "Applied"), ["Applied:1"], "the first Applied day stays");
  assert.deepEqual(go("Applied", "Interview", "Saved"), []);
  assert.deepEqual(go("Applied", "Offer", "Interview"), ["Applied:1", "Interview:3"]);
});

test("replies, waiting time and stages are counted from dated history", () => {
  const seen = run([
    story("a", [["Saved", "2026-12-30"], ["Applied", "2027-01-01"], ["Interview", "2027-01-09"], ["Rejected", "2027-01-20"]]),
    story("b", [["Applied", "2027-01-02"], ["Rejected", "2027-01-06"]]),
    story("c", [["Applied", "2027-01-05"]]), story("d", [["Applied", "2027-01-30"]]), story("e", [["Saved", "2027-01-30"]])
  ]);
  assert.deepEqual([seen.ready, seen.answered, seen.interviewed, seen.tooNew], [3, 2, 1, 1], "two days is too early to call it silence");
  assert.equal(seen.medianReplyDays, 6);
  assert.deepEqual(seen.waiting.map(item => [item.jobId, item.waitingDays]), [["c", 27], ["d", 2]]);
  assert.deepEqual(seen.stages, [{ stage: "Applied", count: 4, refused: 1, open: 2 }, { stage: "Interview", count: 1, refused: 1, open: 0 }, { stage: "Offer", count: 0, refused: 0, open: 0 }]);
  assert.equal(seen.tips[0].id, "follow");
  assert.equal(seen.saved, 1);
});

test("a corrected day replaces the recorded one", () => {
  const item = story("a", [["Applied", "2027-01-20"], ["Interview", "2027-01-21"]]);
  item.events[0].happenedOn = "2027-01-01";
  assert.equal(run([item]).medianReplyDays, 20);
});

test("removed jobs still count, until they are left out; older jobs have no invented day", () => {
  const gone = story("gone", [["Applied", "2027-01-01"], ["Rejected", "2027-01-03"]]);
  const removed = buildApplications([], gone.events, today);
  assert.deepEqual([removed.length, removed[0].removed, removed[0].refused], [1, true, true]);
  assert.equal(buildApplications([], [...gone.events, { ...gone.events[1], id: nextId++, to: "Saved" }], today).length, 0);
  const [old] = buildApplications([{ jobId: "old", status: "Applied", savedAt: "2026-11-01T00:00:00Z", job: job() }], [], today);
  assert.deepEqual([old.appliedOn, old.waitingDays], [null, null]);
  assert.equal(summarise([old], [], today, helpers).ready, 0);
});

test("a difference is only called clear when chance rarely gives it", () => {
  assert.ok(Math.abs(chance(3, 4, 1, 4) - 34 / 70) < 1e-9, "the textbook tea-tasting example");
  assert.equal(chance(0, 5, 0, 5), 1);
  const batch = (prefix: string, n: number, hits: number, mode: string) => Array.from({ length: n }, (_, i) => story(`${prefix}${i}`, i < hits ? [["Applied", "2027-01-01"], ["Interview", "2027-01-05"]] : [["Applied", "2027-01-01"]], { mode, skills: [], region: null }));
  const mode = (...stories: ReturnType<typeof story>[]) => run(stories).comparisons.find(item => item.id === "mode")!.clear;
  assert.equal(mode(...batch("r", 4, 4, "Remote"), ...batch("o", 9, 0, "Hybrid")), null, "four is not enough");
  assert.equal(mode(...batch("r", 6, 2, "Remote"), ...batch("o", 6, 1, "Hybrid")), false);
  assert.equal(mode(...batch("r", 8, 7, "Remote"), ...batch("o", 8, 0, "On-site")), true);
  assert.deepEqual(likelyRange(3, 12), [9, 53]);
  assert.equal(likelyRange(0, 0), null);
});

test("advice follows the evidence and names the missing skill", () => {
  const silent = run(Array.from({ length: 6 }, (_, i) => story(`s${i}`, [["Applied", "2027-01-01"]])));
  assert.deepEqual(silent.tips.map(tip => tip.id), ["follow", "cv", "skill"]);
  assert.match(silent.tips[2].text, /6 of the 6 jobs/);
  assert.deepEqual(silent.missing, [{ skill: "Docker", jobs: 6, href: "/learning-roadmap/docker" }]);
  assert.deepEqual(run([]).tips.map(tip => tip.id), ["find"]);
  assert.equal(run([story("p", [["Applied", "2027-01-01"]])], true).tips.some(tip => tip.id === "follow"), false, "nobody follows up with an invented company");
});

test("the follow-up message says only what the tracker knows", () => {
  const text = followUpMessage({ job: job(), appliedOn: "2027-01-01" }, "Rana Haddad");
  assert.match(text, /Backend Developer position at Cedar on 1 January 2027/);
  assert.match(followUpMessage({ job: job(), appliedOn: null }, ""), /at Cedar and I am[\s\S]*\[Your name\]/);
});

test("history rows from before and after the change are both read; unknown ones are skipped", () => {
  const row = { id: 1, job_id: "5", created_at: "2026-12-27T10:00:00Z", happened_on: null, detail: { from: null, to: "Applied", title: "UI", company: "Outline" } };
  assert.equal(eventRowSchema.parse(row).practice, null);
  assert.equal(buildApplications([], [eventRowSchema.parse(row)], today)[0].job.practice, true, "demo jobs have plain numbers as ids");
  assert.equal(eventRowSchema.safeParse({ ...row, detail: { to: "Hired" } }).success, false);
});

test("the API needs a signed-in owner, CareerForge's own page and valid days", async () => {
  const calls: unknown[] = [];
  const access = (over: Partial<InsightsAccess> = {}): InsightsAccess => ({ userId: crypto.randomUUID(), async setDates(...args) { calls.push(args); return true; }, async leaveOut() { return true; }, async putBack() { return true; }, ...over });
  const request = (method: string, body: unknown, origin = "http://localhost") => new Request("http://localhost/api/v1/application-insights", { method, headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const good = { jobId: "a", dates: [{ id: 1, on: "2027-01-01" }] };
  assert.equal((await insightsHandlers(async () => null).PUT(request("PUT", good))).status, 401);
  const api = insightsHandlers(async () => access());
  assert.equal((await api.PUT(request("PUT", good, "https://evil.example"))).status, 403);
  for (const bad of [{ ...good, dates: [] }, { ...good, dates: [{ id: 1, on: "2027-02-31" }] }, { ...good, dates: [good.dates[0], good.dates[0]] }, { ...good, extra: 1 }]) assert.equal((await api.PUT(request("PUT", bad))).status, 400);
  assert.equal((await api.PUT(request("PUT", good))).status, 200);
  assert.deepEqual(calls, [["a", good.dates]]);
  assert.equal((await insightsHandlers(async () => access({ setDates: async () => false })).PUT(request("PUT", good))).status, 409);
  const back = { jobId: "a", status: "Applied", on: "2026-12-07" };
  assert.equal((await api.POST(request("POST", back))).status, 200);
  assert.equal((await api.POST(request("POST", back, "https://evil.example"))).status, 403);
  for (const bad of [{ ...back, status: "Saved" }, { ...back, on: "soon" }, { ...back, extra: 1 }]) assert.equal((await api.POST(request("POST", bad))).status, 400);
  assert.equal((await insightsHandlers(async () => access({ putBack: async () => false })).POST(request("POST", back))).status, 409);
  assert.equal((await insightsHandlers(async () => access({ leaveOut: async () => false })).DELETE(request("DELETE", { jobId: "a" }))).status, 409);
  assert.equal((await insightsHandlers(async () => access({ leaveOut: async () => { throw new Error("x"); } })).DELETE(request("DELETE", { jobId: "a" }))).status, 503);
});

test("undoing a removal finds the steps and days from before it", () => {
  const event = (id: number, to: "Saved" | "Applied" | "Interview", createdAt: string, happenedOn: string | null = null) =>
    ({ id, jobId: "7", to, title: "Job", company: "Acme", practice: false, mode: null, region: null, happenedOn, createdAt: `${createdAt}T09:00:00Z` });
  const before = [event(1, "Saved", "2026-12-01"), event(2, "Applied", "2026-12-20", "2026-12-07"), event(3, "Interview", "2026-12-22")];
  assert.deepEqual(stepsBeforeRemoval([...before, event(4, "Saved", "2026-12-27")]).map(step => [step.stage, step.on]), [["Applied", "2026-12-07"], ["Interview", "2026-12-22"]]);
  assert.deepEqual(stepsBeforeRemoval([event(1, "Saved", "2026-12-01"), event(2, "Saved", "2026-12-27")]), []);
  assert.deepEqual(stepsBeforeRemoval([]), []);
});
