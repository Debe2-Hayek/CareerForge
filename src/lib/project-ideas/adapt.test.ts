import assert from "node:assert/strict";
import { test } from "node:test";
import { providerFromEnv } from "@/lib/ai/provider";
import type { AiRunStore } from "@/lib/ai/runner";
import { analyseCareer, type SkillWithStatus } from "@/lib/career-analysis/score";
import { getRoadmap, roadmaps } from "@/lib/roadmaps/catalog";
import { adaptFacts, adaptPrompt, aiAdaptSchema, gapsFor, guardAdaptation } from "./adapt";
import { adaptHandlers, type AdaptAccess } from "./adapt-handlers";
import { adaptedProjectSchema, type AdaptedProject } from "./adapted";

const backend = getRoadmap("backend")!;
const project = backend.projects.find(item => item.id === "expense-tracker-api")!;
const detail = (names: string[] = [], roadmap = backend) => analyseCareer(roadmap, names.map((name): SkillWithStatus => ({ name, status: "self_declared" })), {});

test("every project of every roadmap gets up to six real gaps, its own first", () => {
  for (const roadmap of roadmaps) {
    const career = detail(["Python"], roadmap);
    const open = new Set(career.topics.filter(topic => topic.priority !== "optional" && topic.evidence === "none").map(topic => topic.id));
    for (const item of roadmap.projects) {
      const gaps = gapsFor(roadmap, item, career);
      assert.ok(gaps.length === Math.min(6, open.size) && gaps.every(gap => open.has(gap.id)), `${roadmap.id}/${item.id}`);
      assert.equal(new Set(gaps.map(gap => gap.id)).size, gaps.length);
    }
  }
  assert.ok(!gapsFor(backend, project, detail(["Python"])).some(gap => gap.title === "Python"), "a known skill is not a gap");
});

const { facts, gaps } = adaptFacts(backend, project, detail(["Python"]), "a football club");
const step = (value: Partial<{ title: string; detail: string; requirements: string[]; gaps: string[] }>) => ({ title: "Step", detail: "Do it.", requirements: [], gaps: [], ...value });
const full = facts.requirements.map(item => step({ detail: `${item.text}.`, requirements: [item.id] }));

test("the prompt holds the brief, theme, topic names and our own text, and no profile fields", () => {
  const { user } = adaptPrompt(facts);
  assert.match(user, /a football club/);
  assert.ok(facts.alreadyCovered.includes("Python"));
  assert.ok(facts.gaps.every(gap => gap.about.length > 20));
  assert.deepEqual(Object.keys(facts).sort(), ["alreadyCovered", "gaps", "project", "requirements", "theme"]);
});

test("a complete answer is kept as it is", () => {
  const plan = guardAdaptation({ intro: "Built for a club.", steps: full }, facts, gaps, false)!;
  assert.equal(plan.steps.length, facts.requirements.length);
  assert.ok(plan.steps.every(item => !item.restored));
  assert.ok(adaptedProjectSchema.safeParse(plan).success);
});

test("a requirement the AI drops, or only claims to cover, comes back from the brief", () => {
  const plan = guardAdaptation({ intro: "", steps: [...full.slice(2), step({ detail: "Paint the kit room.", requirements: ["r1"] })] }, facts, gaps, false)!;
  assert.deepEqual(plan.steps.filter(item => item.restored).map(item => item.detail), facts.requirements.slice(0, 2).map(item => item.text));
});

test("invented numbers, links and claims are removed sentence by sentence; false gap labels are dropped", () => {
  const topic = facts.gaps[0];
  const plan = guardAdaptation({ intro: "You are certified. Built for a club.", steps: [...full,
    step({ title: "Mixed", detail: `Practise ${topic.topic} here. Handle 98765 users. See https://evil.example now.`, gaps: [topic.id, "g99"] }),
    step({ title: "Unrelated", detail: "Paint the wall.", gaps: [topic.id] }),
    step({ title: "Gone", detail: "Reach 98765 users." })] }, facts, gaps, false)!;
  assert.equal(plan.intro, "Built for a club.");
  const mixed = plan.steps.find(item => item.title === "Mixed")!;
  assert.equal(mixed.detail, `Practise ${topic.topic} here.`);
  assert.deepEqual(mixed.gaps, [gaps[0]]);
  assert.deepEqual(plan.steps.find(item => item.title === "Unrelated")!.gaps, []);
  assert.ok(!plan.steps.some(item => item.title === "Gone"));
  assert.equal(guardAdaptation({ intro: "", steps: [step({ detail: "Reach 98765 users." })] }, facts, gaps, false), null);
});

test("a badly shaped AI answer never throws past the schema", () => {
  assert.deepEqual(aiAdaptSchema.parse({ steps: [{ title: "A", detail: "B" }, { title: "" }, {}] }), { intro: "", steps: [{ title: "A", detail: "B", requirements: [], gaps: [] }] });
  assert.equal(aiAdaptSchema.safeParse({ steps: "no" }).success, false);
});

const runs: AiRunStore = { async reserve() { return { status: "reserved", runId: "r", remaining: 4 }; }, async finish() {} };
const fake = () => providerFromEnv({ AI_FAKE: "1", NODE_ENV: "test" })!.provider;
const ORIGIN = "http://localhost:3000";
const req = (body: unknown, method = "POST", origin = ORIGIN) => new Request(`${ORIGIN}/api/v1/learning/adapt-project`, { method, headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify(body) });

test("endpoint: session, origin, input, unknown projects, limits, saving and removing", async () => {
  const saved: (AdaptedProject | null)[] = [];
  const access: AdaptAccess = { runs, detail: async roadmap => detail([], roadmap), save: async (_r, _p, plan) => { saved.push(plan); } };
  const { POST, DELETE } = adaptHandlers(async () => access, fake);
  const good = { roadmapId: "backend", projectId: project.id, theme: "a football club" };
  assert.equal((await adaptHandlers(async () => null, fake).POST(req(good))).status, 401);
  assert.equal((await POST(req(good, "POST", "https://evil.example"))).status, 403);
  for (const body of [{}, { ...good, theme: "<script>" }, { ...good, theme: "x".repeat(61) }, { ...good, roadmapId: "../x" }, { ...good, extra: 1 }]) assert.equal((await POST(req(body))).status, 400, JSON.stringify(body));
  assert.equal((await POST(req({ ...good, projectId: "nothing" }))).status, 404);
  assert.equal((await adaptHandlers(async () => access, () => null).POST(req(good))).status, 501);
  const limited: AiRunStore = { ...runs, async reserve() { return { status: "limited", retryAfter: 60 }; } };
  const refused = await adaptHandlers(async () => ({ ...access, runs: limited }), fake).POST(req(good));
  assert.deepEqual([refused.status, refused.headers.get("Retry-After")], [429, "60"]);
  assert.equal(saved.length, 0);

  const body = await (await POST(req(good))).json() as { plan: AdaptedProject; saved: boolean; remaining: number };
  assert.deepEqual([body.saved, body.remaining, body.plan.test, body.plan.theme], [true, 4, true, "a football club"]);
  assert.equal(body.plan.steps.at(-1)!.restored, true, "the test AI leaves the last requirement out");
  assert.ok(!JSON.stringify(body.plan).includes("98765"));
  assert.deepEqual(saved, [body.plan]);
  assert.equal((await DELETE(req(good, "DELETE"))).status, 200);
  assert.equal(saved.at(-1), null);

  const unsaved = await adaptHandlers(async () => ({ ...access, save: async () => { throw new Error("down"); } }), fake).POST(req(good));
  assert.equal((await unsaved.json() as { saved: boolean }).saved, false, "a failed save does not lose the answer");
});

test("with no gaps, a theme is needed", async () => {
  const known = Object.fromEntries(backend.sections.flatMap(section => section.topics).map(topic => [topic.id, { state: "completed" as const, via: null }]));
  const { POST } = adaptHandlers(async () => ({ runs, detail: async () => analyseCareer(backend, [], known), save: async () => {} }), fake);
  assert.equal((await POST(req({ roadmapId: "backend", projectId: project.id }))).status, 422);
  assert.equal((await POST(req({ roadmapId: "backend", projectId: project.id, theme: "a library" }))).status, 200);
});
