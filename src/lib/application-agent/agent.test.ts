import assert from "node:assert/strict";
import { test } from "node:test";
import { AiError, createFakeProvider, type AiProvider, type AiRequest } from "@/lib/ai/provider";
import { builderDataSchema } from "@/lib/portfolio-site";
import { AiLimitError, type AiRunStore } from "@/lib/ai/runner";
import type { CandidateInput } from "@/lib/cv-analysis/score";
import { checkDraft, keepSupported, problemWith, type CheckContext } from "./check";
import { checkGroups } from "./check-cases";
import { initialState, judgeSentences, runAgent, type AgentDeps, type AgentJob } from "./graph";
import { agentHandlers, type AgentAccess } from "./handlers";
import { agentStateSchema, type AgentEvent, type AgentFact, type AgentRun, type AgentState, type Draft } from "./model";

const facts: AgentFact[] = [
  { id: "f1", kind: "about", text: "Junior backend developer. I like clear APIs." },
  { id: "f2", kind: "experience", text: "Backend Intern at Areeba, Jun 2024 – Aug 2024. Built REST endpoints in Python for the payments team and wrote unit tests." },
  { id: "f3", kind: "education", text: "BS Computer Science, Lebanese University, Sep 2021 – Jun 2025." },
  { id: "f4", kind: "skill", text: "Skill: Python (Verified)" }, { id: "f5", kind: "skill", text: "Skill: SQL (Self-declared)" }
];
const job: AgentJob = { id: "j1", title: "Junior Python Developer", company: "Cedar Apps", skills: ["Python", "SQL", "Docker"], description: "Cedar Apps in Beirut needs a junior developer with Python, SQL and Docker. 3+ years preferred.", experienceLevel: "entry", demo: true, applyUrl: null, open: true, trackerStatus: "Saved" };
const candidate: CandidateInput = { headline: "Junior backend developer", skills: [{ name: "Python", status: "verified" }, { name: "SQL", status: "self_declared" }], project: "", checkable: [],
  experience: [{ role: "Backend Intern", company: "Areeba", startDate: "2024-06-01", endDate: "2024-08-31", isCurrent: false }], education: [{ degree: "BS Computer Science", institution: "Lebanese University" }] };
const context: CheckContext = { facts, job, skills: ["Python", "SQL"] };

test("fact check: false or stretched sentences are refused", () => {
  const refused: [string, string[], "summary" | "highlights" | "letter"][] = [
    ["Built REST endpoints in Python and Docker.", ["f2"], "highlights"],
    ["I have used Docker for my projects.", ["f2"], "letter"],
    ["Built REST endpoints serving 500 requests.", ["f2"], "highlights"],
    ["Junior developer with 3 years of Python.", ["f4"], "summary"],
    ["I bring three years of Python experience.", ["f4"], "letter"],
    ["Expert Python developer.", ["f4"], "summary"],
    ["I worked with engineers at Google on payments.", ["f2"], "letter"],
    ["Managed the marketing budget and hired staff.", ["f2"], "highlights"],
    ["I led a national campaign to raise awareness.", ["f2"], "letter"],
    ["I built REST endpoints in Python.", [], "letter"],
    ["Built REST endpoints in Python.", [], "highlights"],
    ["Built REST endpoints in Python.", ["f99"], "highlights"],
    ["Built REST endpoints in Python to improve reliability.", ["f2"], "highlights"],
    ["I wrote unit tests that reduced bugs in Python.", ["f2"], "letter"],
    ["I am a Docker developer applying for this role.", [], "letter"],
    ["Developer with a verified Python skill.", ["f4"], "summary"],
    ["I also have self-declared SQL skills.", ["f5"], "letter"],
    ["See my work at https://evil.example.", ["f2"], "letter"]
  ];
  for (const [text, ids, section] of refused) assert.ok(problemWith(text, ids, section, context), text);
});

test("fact check: true sentences pass, and the posting may be named", () => {
  const allowed: [string, string[], "summary" | "highlights" | "letter"][] = [
    ["Built REST endpoints in Python for the payments team.", ["f2"], "highlights"],
    ["Backend developer with Python and SQL and a BS in Computer Science.", ["f1", "f3", "f4"], "summary"],
    ["I am applying for the Junior Python Developer role at Cedar Apps in Beirut.", [], "letter"],
    ["I would like to improve my skills with your team.", [], "letter"],
    ["As a Backend Intern at Areeba, I built REST endpoints in Python and wrote unit tests.", ["f2"], "letter"],
    ["I would welcome the chance to talk about how I can help.", [], "letter"]
  ];
  for (const [text, ids, section] of allowed) assert.equal(problemWith(text, ids, section, context), null, text);
});

test("naming the job is not claiming its skills", () => {
  const analyst = { ...context, job: { title: "Data Analyst Intern", company: "Souk", description: "Analyse campaigns." } };
  assert.equal(problemWith("I am applying for the Data Analyst Intern role at Souk.", [], "letter", analyst), null);
  assert.ok(problemWith("I built dashboards as a Data Analyst Intern for this job.", ["f2"], "letter", analyst));
  assert.ok(problemWith("Data Analyst Intern with Python.", ["f4"], "summary", analyst));
});

test("empty phrases go back to the writer, but the student may keep their own", () => {
  const draft: Draft = { headline: "", summary: [{ text: "Backend developer with Python and SQL.", facts: ["f1", "f4", "f5"] }], highlights: [], letter: [{ text: "I am confident that I would help. I would like to join.", facts: [] }] };
  assert.match(checkDraft(draft, context)[0].problem, /empty phrase/);
  assert.equal(keepSupported(draft, context).draft.letter[0].text, "I would like to join.");
  assert.equal(problemWith("I am confident that I would help.", [], "letter", context), null);
});

test("only the unsupported sentence is left out, and what is kept always passes the check", () => {
  const draft: Draft = { headline: "Senior Google architect", summary: [{ text: "Backend developer with Python and SQL. Led 40 engineers.", facts: ["f1", "f4", "f5"] }], highlights: [{ text: "Won an award.", facts: ["f2"] }], letter: [{ text: "I would like to help.", facts: [] }] };
  assert.equal(checkDraft(draft, context).length, 3);
  const { draft: kept, removed } = keepSupported(draft, context);
  assert.equal(removed, 3);
  assert.deepEqual([kept.headline, kept.summary[0].text, kept.highlights], ["", "Backend developer with Python and SQL.", []]);
  assert.deepEqual(checkDraft(kept, context), []);
});

const store = (): AiRunStore & { calls: number } => ({ calls: 0, async reserve() { this.calls++; return { status: "reserved", runId: "r", remaining: 9 }; }, async finish() {} });
const good: Draft = { headline: "Junior backend developer", summary: [{ text: "Backend developer with Python and SQL.", facts: ["f1", "f4", "f5"] }], highlights: [], letter: [{ text: "I would like to help Cedar Apps.", facts: [] }] };
const lying: Draft = { ...good, summary: [{ text: "Expert who led 40 engineers.", facts: ["f1"] }, ...good.summary] };
const sentencesIn = (request: AiRequest) => JSON.parse(/<sentences>\n(.*)\n<\/sentences>/.exec(request.user)![1]) as { id: string; text: string }[];
/** Plays fixed answers for the writer, the reviewer and the meaning checker, and records what each was asked. */
function script(writes: Draft[], reviews: { text: string; problem: string }[][], unproven: string[] = []) {
  const asked: { role: "writer" | "reviewer" | "judge"; request: AiRequest }[] = [];
  const provider: AiProvider = { async complete(request) {
    if (request.system.includes("the job analyst")) return { model: "m", content: JSON.stringify({ requirements: [] }) };
    const role = request.system.includes("the writer in") ? "writer" as const : request.system.includes("the meaning checker") ? "judge" as const : "reviewer" as const;
    const turn = asked.filter(item => item.role === role).length;
    asked.push({ role, request });
    if (role === "judge") return { model: "m", content: JSON.stringify({ sentences: sentencesIn(request).map(({ id, text }) => ({ id, claim: "x", verdict: unproven.includes(text) ? "false" : "true" })) }) };
    return { model: "m", content: JSON.stringify(role === "writer" ? writes[Math.min(turn, writes.length - 1)] : { issues: reviews[turn] ?? [] }) };
  } };
  return { provider, asked };
}
const deps = (over: Partial<AgentDeps> = {}): AgentDeps => ({ job, candidate, facts: facts.map(({ kind, text }) => ({ kind, text })), anyway: false, provider: script([good], []).provider, runs: store(), now: new Date("2026-12-26"), ...over });
async function run(over: Partial<AgentDeps> = {}, from?: AgentState) {
  const used = deps(over), states: AgentState[] = [];
  for await (const state of runAgent(from ?? initialState(used.job), used)) states.push(state);
  return { states, last: states[states.length - 1], path: (states[states.length - 1]?.log ?? []).map(item => item.node).join(" ") };
}

test("graph: a clean draft is reviewed once and reaches the student", async () => {
  const { states, last, path } = await run();
  assert.equal(path, "eligibility evidence analyse write check review verify tailor finish");
  assert.equal(last.next, "end");
  assert.equal(last.result?.summary, "Backend developer with Python and SQL.");
  assert.deepEqual(last.match?.missing, ["Docker"]);
  for (const state of states) assert.ok(agentStateSchema.safeParse(state).success, "every step can be saved");
});

test("graph: unsupported text goes back to the writer with the reasons, before any review", async () => {
  const { provider, asked } = script([lying, good], [[]]);
  const { path, last } = await run({ provider });
  assert.equal(path, "eligibility evidence analyse write check write check review verify tailor finish");
  assert.match(asked[1].request.user, /<issues>[\s\S]*Expert who led 40 engineers/);
  assert.equal(last.removed, 0);
});

test("graph: the reviewer can ask for a change; never more than two revisions", async () => {
  const issue = [{ text: "", problem: "Mention the internship." }];
  const { provider, asked } = script([good], [issue, issue, issue]);
  const { path, last } = await run({ provider });
  assert.equal(path, "eligibility evidence analyse write check review write check review write check verify tailor finish");
  assert.equal(asked.length, 6);
  assert.equal(last.revisions, 2);
});

test("graph: a writer that keeps inventing never gets its claim to the student", async () => {
  const { last } = await run({ provider: script([lying], []).provider });
  assert.equal(last.revisions, 2);
  assert.equal(last.removed, 1);
  assert.ok(!JSON.stringify(last.result).includes("40 engineers"));
});

test("graph: a false claim in the profile's own words goes back to the writer, and is left out if it stays", async () => {
  const claim = "Backend intern who wrote unit tests for the payments team in Python.";
  const draft: Draft = { ...good, summary: [...good.summary, { text: claim, facts: ["f1", "f2", "f3", "f4", "f5"] }] };
  const fixed = script([draft, good], [], [claim]);
  const first = await run({ provider: fixed.provider });
  assert.equal(first.path, "eligibility evidence analyse write check review verify write check review verify tailor finish");
  assert.match(fixed.asked.filter(item => item.role === "writer")[1].request.user, /<issues>[\s\S]*Your profile does not prove this/);
  const stubborn = await run({ provider: script([draft], [], [claim]).provider });
  assert.equal(stubborn.last.revisions, 2);
  assert.equal(stubborn.last.removed, 1);
  assert.equal(stubborn.last.result?.summary, good.summary[0].text);
});

test("a sentence the meaning check does not answer counts as unproven", async () => {
  const provider: AiProvider = { async complete() { return { model: "m", content: JSON.stringify({ sentences: [{ id: "s1", claim: "none", verdict: "none" }] }) }; } };
  assert.deepEqual((await judgeSentences(store(), provider, job, facts, ["One.", "Two."])).map(item => item.text), ["Two."]);
});

test("the labelled sentences: code alone keeps every true one", () => {
  for (const group of checkGroups) for (const [ok, section, ids, text] of group.rows) if (ok) assert.equal(problemWith(text, ids.split(" ").filter(Boolean), section, group), null, text);
});

test("graph: a repeat run reads every stored answer back and calls no AI", async () => {
  const saved = new Map<string, unknown>(), ids = new Map<string, string>();
  const runs: AiRunStore = {
    async reserve(_feature, hash) { if (saved.has(hash)) return { status: "cached", output: saved.get(hash) }; const runId = String(ids.size); ids.set(runId, hash); return { status: "reserved", runId, remaining: 9 }; },
    async finish(runId, _model, output) { if (output !== null) saved.set(ids.get(runId)!, JSON.parse(JSON.stringify(output))); }
  };
  const provider = createFakeProvider();
  const first = await run({ provider, runs });
  const calls = ids.size;
  const again = await run({ provider, runs });
  assert.deepEqual(again.last, first.last);
  assert.equal(ids.size, calls);
});

test("graph: code stops a job that should not be written for, without any AI call", async () => {
  for (const [over, code] of [
    [{ job: { ...job, open: false } }, "closed"], [{ job: { ...job, trackerStatus: "Applied" } }, "applied"],
    [{ excluded: [" cedar APPS "] }, "excluded"], [{ minMatch: 100 }, "low_match"],
    [{ candidate: { ...candidate, skills: [], experience: [], project: "" } }, "empty_profile"],
    [{ job: { ...job, title: "Head Chef", skills: ["Kotlin", "Swift"], description: "8+ years. Degree not needed.", experienceLevel: "senior" } }, "no_match"],
    [{ job: { ...job, title: "Head Chef", skills: [], description: "Cook for guests. 8+ years.", experienceLevel: "senior" } }, "low_match"]
  ] as const) {
    const runs = store();
    const { last, path } = await run({ ...over, runs } as Partial<AgentDeps>);
    assert.deepEqual([last.stopped?.code, path, runs.calls, last.result], [code, "eligibility", 0, null]);
  }
  const anyway = await run({ anyway: true, job: { ...job, title: "Head Chef", skills: ["Kotlin"], description: "8+ years.", experienceLevel: "senior" } });
  assert.equal(anyway.last.stopped, null, "the student can go ahead");
});

test("graph: the AI never gets skills the job asks for and the student lacks, a name, or more than 16 facts", async () => {
  const { provider, asked } = script([good], []);
  const many = Array.from({ length: 30 }, (_, i) => ({ kind: "skill" as const, text: `Skill: Tool${i} (Self-declared)` }));
  const { last } = await run({ provider, facts: [...many, ...facts.map(({ kind, text }) => ({ kind, text }))] });
  assert.equal(last.facts.length, 16);
  assert.ok(last.facts.some(fact => fact.text.includes("Areeba")), "work comes before unrelated skills");
  assert.deepEqual(JSON.parse(/<job>\n(.*)\n<\/job>/.exec(asked[0].request.user)![1]).asksFor, ["Python", "SQL"]);
});

test("graph: a cut-off run continues from its saved step", async () => {
  const { states } = await run();
  const saved = states.find(state => state.next === "review")!;
  const { provider, asked } = script([good], []);
  const { path } = await run({ provider }, JSON.parse(JSON.stringify(saved)));
  assert.deepEqual(asked.map(item => item.role), ["reviewer", "judge"], "the draft is not written again");
  assert.equal(path, "eligibility evidence analyse write check review verify tailor finish");
});

const ORIGIN = "http://localhost:3000";
const req = (method: string, body: unknown, origin = ORIGIN) => new Request(`${ORIGIN}/api/v1/application-agent`, { method, headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify(body) });
const events = async (response: Response) => (await response.text()).trim().split("\n").map(line => JSON.parse(line) as AgentEvent);
function memory(over: Partial<AgentAccess> = {}) {
  let saved: AgentRun | null = null; const tracked: string[] = [];
  const access: AgentAccess = { runs: store(), job: async id => id === "j1" ? job : null, applicant: async () => ({ candidate, facts: facts.map(({ kind, text }) => ({ kind, text })) }),
    read: async () => saved, save: async (jobId, status, state) => { saved = { jobId, status, state, updatedAt: "2026-12-26T00:00:00Z" }; }, rules: async () => ({ minMatch: 35, excluded: [] }), locked: async () => false, remove: async () => { saved = null; }, track: async id => { tracked.push(id); }, ...over };
  return { access, tracked, get: () => saved };
}

test("endpoint: session, origin, input, steps, decision once, removal", async () => {
  const box = memory();
  const { POST, PATCH, DELETE } = agentHandlers(async () => box.access, createFakeProvider);
  assert.equal((await agentHandlers(async () => null, createFakeProvider).POST(req("POST", { jobId: "j1" }))).status, 401);
  assert.equal((await POST(req("POST", { jobId: "j1" }, "https://evil.example"))).status, 403);
  assert.equal((await POST(req("POST", { jobId: "../x" }))).status, 400);
  assert.equal((await POST(req("POST", { jobId: "other" }))).status, 404);
  assert.equal((await agentHandlers(async () => box.access, () => null).POST(req("POST", { jobId: "j1" }))).status, 501);
  assert.equal((await PATCH(req("PATCH", { jobId: "j1", decision: "approve" }))).status, 404, "nothing to approve yet");

  const list = await events(await POST(req("POST", { jobId: "j1" })));
  assert.deepEqual(list.map(event => event.type === "step" ? event.node : event.type), ["eligibility", "evidence", "analyse", "write", "check", "write", "check", "review", "verify", "tailor", "finish", "done"]);
  assert.equal(box.get()?.status, "review");
  assert.equal(box.get()?.state.test, true);
  assert.deepEqual(box.tracked, ["j1"], "a job you write for is in your list");

  const approved = await (await PATCH(req("PATCH", { jobId: "j1", decision: "approve", letter: "I would like to help." }))).json() as { run: AgentRun };
  assert.deepEqual([approved.run.status, approved.run.state.result?.letter, approved.run.state.result?.edited], ["approved", "I would like to help.", true]);
  assert.deepEqual(box.tracked, ["j1", "j1"]);
  assert.equal((await PATCH(req("PATCH", { jobId: "j1", decision: "decline" }))).status, 409);
  assert.equal((await DELETE(req("DELETE", { jobId: "j1" }))).status, 200);
  assert.equal(box.get(), null);
});

test("endpoint: the student's own sentences are checked, with a warning they can overrule", async () => {
  const box = memory();
  let down = false;
  const fake = createFakeProvider();
  const { POST, PATCH } = agentHandlers(async () => box.access, () => ({ async complete(request) { if (down) throw new AiError("AI_TIMEOUT", "slow"); return fake.complete(request); } }));
  await events(await POST(req("POST", { jobId: "j1" })));
  const edit = async (body: object) => await (await PATCH(req("PATCH", { jobId: "j1", decision: "approve", ...body }))).json() as { run?: AgentRun; warning?: { issues: { text: string }[]; meaningChecked: boolean } };
  const mine = { highlights: ["Used Docker for my projects.", "Led the payments team in Python."] };
  const warned = await edit(mine);
  assert.deepEqual(warned.warning?.issues.map(issue => issue.text), mine.highlights, "one caught by code, one by meaning");
  assert.equal(box.get()?.status, "review", "nothing is saved before the student confirms");
  down = true;
  assert.equal((await edit({ highlights: ["Wrote unit tests in Python."] })).warning?.meaningChecked, false, "a failed check is said, not hidden");
  assert.deepEqual((await edit({ ...mine, confirmed: true })).run?.state.result?.highlights, mine.highlights);
});

test("endpoint: an application that was sent cannot be prepared again or deleted", async () => {
  const box = memory({ locked: async () => true });
  const { POST, DELETE } = agentHandlers(async () => box.access, createFakeProvider);
  assert.equal((await POST(req("POST", { jobId: "j1" }))).status, 409);
  assert.equal((await DELETE(req("DELETE", { jobId: "j1" }))).status, 409);
});

test("endpoint: a limit or AI failure keeps the progress, and the run can continue", async () => {
  let fail: Error | null = new AiLimitError("AI_DAILY_LIMIT", "Used up.", 60);
  const fake = createFakeProvider();
  const box = memory();
  const provider = (): AiProvider => ({ async complete(request) { if (fail && request.system.includes("the reviewer in")) throw fail; return fake.complete(request); } });
  const { POST } = agentHandlers(async () => box.access, provider);
  const first = await events(await POST(req("POST", { jobId: "j1" })));
  const stopped = first[first.length - 1];
  assert.ok(stopped.type === "error" && stopped.code === "AI_DAILY_LIMIT" && stopped.run?.status === "running");
  assert.equal(box.get()?.state.next, "review");
  fail = new AiError("AI_TIMEOUT", "slow");
  assert.equal((await events(await POST(req("POST", { jobId: "j1", resume: true })))).at(-1)?.type, "error");
  fail = null;
  const rest = await events(await POST(req("POST", { jobId: "j1", resume: true })));
  assert.deepEqual(rest.map(event => event.type === "step" ? event.node : event.type), ["review", "verify", "tailor", "finish", "done"]);
});

const myCv = builderDataSchema.parse({ name: "Rana Haddad", email: "rana@example.com", role: "Student", skills: ["SQL", "Python"],
  experience: [{ company: "Areeba", title: "Backend Intern", period: "2024", bullets: ["Built REST endpoints in Python for the payments team.", "Wrote unit tests."] }] });

test("graph: the analyst may not invent a requirement, and code decides who has a skill", async () => {
  const base = script([good], []).provider;
  const requirements = [
    { text: "Python", quote: "junior developer with Python", need: "must", facts: [] },
    { text: "Docker", quote: "SQL and Docker", need: "must", facts: ["f2"] },
    { text: "Three years of work", quote: "3+ years preferred", need: "nice to have", facts: ["f99"] },
    { text: "Fluent English", quote: "needs a junior developer", need: "must", facts: [] },
    { text: "Pilot licence", quote: "must fly helicopters", need: "must", facts: ["f1"] }
  ];
  const { last } = await run({ facts: [...facts.map(({ kind, text }) => ({ kind, text })), { kind: "language", text: "Language: English (Fluent)" }], provider: { complete: async request => request.system.includes("the job analyst") ? { model: "m", content: JSON.stringify({ requirements }) } : base.complete(request) } });
  assert.deepEqual(last.requirements.map(item => [item.text, item.need, item.facts.length > 0]), [["Python", "must", true], ["Docker", "must", false], ["Three years of work", "nice", false], ["Fluent English", "must", true]]);
  assert.match(last.requirements[1].learn ?? "", /^\/learning-roadmap\//);
});

test("graph: the whole CV is fitted, invented skills stay out, and contact details never reach the AI", async () => {
  const asked: string[] = [], fake = createFakeProvider();
  const { last } = await run({ cv: myCv, provider: { complete: request => { asked.push(request.user); return fake.complete(request); } } });
  assert.deepEqual(last.tailored?.cv.experience[0].bullets, ["Wrote unit tests.", "Developed REST endpoints in Python for the payments team."]);
  assert.deepEqual([last.tailored?.changes.length, last.tailored?.refused], [1, 1]);
  assert.ok(!JSON.stringify(last.tailored).includes("Kubernetes"));
  assert.ok(!asked.join("\n").includes("rana@example.com") && !asked.join("\n").includes("Rana"));
  assert.ok(agentStateSchema.safeParse(JSON.parse(JSON.stringify(last))).success);
  assert.equal(myCv.experience[0].bullets[0], "Built REST endpoints in Python for the payments team.", "the CV itself is untouched");
});

test("graph: a reworded line the meaning check refuses stays as the student wrote it", async () => {
  const fake = createFakeProvider();
  const provider: AiProvider = { complete: async request => request.system.includes("the meaning checker") && request.user.includes("Backend Intern at Areeba: ") ? { model: "m", content: JSON.stringify({ sentences: [{ id: "s1", claim: "x", verdict: "false" }] }) } : fake.complete(request) };
  const { last } = await run({ cv: myCv, provider });
  assert.deepEqual(last.tailored?.changes, []);
  assert.ok(last.tailored?.cv.experience[0].bullets.includes("Built REST endpoints in Python for the payments team."));
});

test("endpoint: the student can keep their own lines, and an application from before the CV tailor still opens", async () => {
  const box = memory({ applicant: async () => ({ candidate, facts: facts.map(({ kind, text }) => ({ kind, text })), cv: myCv }) });
  const { POST, PATCH } = agentHandlers(async () => box.access, createFakeProvider);
  await events(await POST(req("POST", { jobId: "j1" })));
  const { run: approved } = await (await PATCH(req("PATCH", { jobId: "j1", decision: "approve", own: [0, 0, 7] }))).json() as { run: AgentRun };
  assert.deepEqual(approved.state.tailored?.own, [0]);
  const old = JSON.parse(JSON.stringify(approved.state)); delete old.requirements; delete old.tailored;
  const read = agentStateSchema.parse(old);
  assert.deepEqual([read.requirements, read.tailored], [[], null]);
});
