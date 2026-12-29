import assert from "node:assert/strict";
import test from "node:test";
import { roadmaps, roleRoadmaps } from "../roadmaps/catalog";
import { demandFiltersSchema, groupListings, skillDemand, type ListingRow } from "./demand";
import { learnFirst, skillDemandSchema } from "./demand-view";
import { careerDemandHandlers, type CareerDemandAccess } from "./handlers";
import { careersOf, careerTitles } from "./job-titles";

const job = (title: string, company: string, skills: string[], more: Partial<ListingRow> = {}): ListingRow => ({ title, company, skills, region: "worldwide", work_mode: "Remote", experience_level: "mid", ...more });
const devops = { id: "devops", topics: [{ title: "Containers with Docker", href: "/learning-roadmap/devops?topic=docker" }] };
const count = (rows: ListingRow[], filters = {}, profile: string[] = [], career = devops) => skillDemand(groupListings(rows), career, filters, profile, roadmaps);
const companies = (n: number, title: string, skills: (i: number) => string[]) => Array.from({ length: n }, (_, i) => job(title, `Company ${i}`, skills(i)));

test("every career has a title rule, and sister careers exist", () => {
  assert.deepEqual(Object.keys(careerTitles).sort(), roleRoadmaps.map(item => item.id).sort());
  for (const rule of Object.values(careerTitles)) if (rule.near) assert.ok(careerTitles[rule.near], rule.near);
});

test("titles reach the right careers, and look-alikes do not", () => {
  const cases: [string, string[]][] = [
    ["Senior DevOps Engineer (m/w/d)", ["devops"]], ["Senior Fullstack Engineer", ["full-stack"]], ["Front-End Developer", ["frontend"]], ["Senior .NET Developer", ["backend"]],
    ["React Native Developer", ["android", "ios"]], ["Webentwickler", ["frontend"]], ["Senior Data Analyst - SQL", ["data-analyst"]], ["Data Engineer", ["data-engineer"]], ["UX Designer", ["product-designer", "ux-design"]],
    ["AI QA Trainer – LLM Evaluation", []], ["Android Personal Account Rater", []], ["AI Safety Evaluator – French", []], ["Product Lead Counsel", []], ["Security Guard", []], ["Accountant", []], ["Javanese Translator", []], ["Socket Fitter", []]
  ];
  for (const [title, careers] of cases) assert.deepEqual(careersOf(title).sort(), careers, title);
});

test("percentages are plain counting over different jobs", () => {
  const result = count(companies(20, "DevOps Engineer", i => i < 15 ? ["Docker", "Git"] : ["Git"]));
  assert.equal(result.jobs, 20); assert.equal(result.companies, 20); assert.equal(result.added, null);
  assert.deepEqual(result.skills.map(skill => [skill.name, skill.jobs, skill.percent]), [["Git", 20, 100], ["Docker", 15, 75]]);
  assert.ok(skillDemandSchema.safeParse(result).success);
});

test("one job in ten cities counts once, and one company counts at most five jobs", () => {
  const cities = Array.from({ length: 10 }, () => job("DevOps Engineer", "Everywhere Ltd", ["Docker"]));
  assert.equal(count(cities).jobs, 1);
  const many = Array.from({ length: 30 }, (_, i) => job(`DevOps Engineer ${i}`, "Big Ltd", ["Linux"]));
  const result = count([...many, ...companies(15, "DevOps Engineer", () => ["Docker"])]);
  assert.equal(result.jobs, 20);
  assert.deepEqual(result.skills.map(skill => [skill.name, skill.percent]), [["Docker", 75], ["Linux", 25]]);
});

test("company talk is not a skill, except where it is the job; jobs without skills are not counted", () => {
  const rows = companies(12, "DevOps Engineer", () => ["Recruitment", "Compliance", "Docker"]);
  assert.deepEqual(count([...rows, job("DevOps Engineer", "Silent", [])]).skills.map(skill => skill.name), ["Docker"]);
  assert.equal(count([...rows, job("DevOps Engineer", "Silent", [])]).jobs, 12);
  assert.ok(count(companies(12, "GRC Analyst", () => ["Compliance"]), {}, [], { id: "grc-analyst", topics: [] }).skills.some(skill => skill.name === "Compliance"));
});

test("filters narrow the jobs", () => {
  const rows = [...companies(12, "DevOps Engineer", () => ["Docker"]), job("DevOps Engineer", "Beirut Co", ["Azure"], { region: "lebanon", work_mode: "On-site", experience_level: "entry" })];
  for (const filters of [{ region: "lebanon" }, { mode: "On-site" }, { level: "entry" }]) {
    const result = count(rows, demandFiltersSchema.parse(filters));
    assert.equal(result.jobs, 1); assert.deepEqual(result.skills.map(skill => [skill.name, skill.jobs, skill.percent]), [["Azure", 1, null]], "too few for a percentage");
  }
  assert.equal(demandFiltersSchema.safeParse({ region: "moon" }).success, false);
});

test("a career with few jobs adds its sister career and says so", () => {
  const rows = [job("Penetration Tester", "A", ["Linux"]), ...companies(12, "Security Analyst", () => ["Python"])];
  const result = count(rows, {}, [], { id: "penetration-tester", topics: [] });
  assert.equal(result.jobs, 13); assert.equal(result.added?.own, 1); assert.equal(result.added?.title, roadmaps.find(item => item.id === "cyber-security")!.title);
  assert.equal(count([]).jobs, 0);
});

test("own skills are marked, and what to learn next is one the roadmaps teach", () => {
  const { skills } = count(companies(12, "DevOps Engineer", () => ["English", "React", "Docker", "AWS"]), {}, ["Next.js", "docker"]);
  const by = (name: string) => skills.find(skill => skill.name === name)!;
  assert.equal(by("Docker").have, "docker"); assert.equal(by("React").have, "Next.js", "Next.js shows React");
  assert.equal(by("Docker").href, "/learning-roadmap/devops?topic=docker"); assert.equal(by("AWS").href, "/learning-roadmap/aws"); assert.equal(by("English").href, null);
  assert.equal(learnFirst(skills)?.name, "AWS");
  const web = { id: "frontend", topics: [{ title: "JavaScript", href: "js" }, { title: "TypeScript", href: "ts" }, { title: "React", href: "react" }] };
  assert.deepEqual(count(companies(12, "Frontend Developer", () => ["React", "TypeScript"]), {}, [], web).skills.map(skill => skill.href), ["react", "ts"], "a skill opens its own topic, not one it also shows");
  assert.equal(learnFirst(skills.filter(skill => skill.have)), null);
  assert.equal(learnFirst(count(companies(2, "DevOps Engineer", () => ["AWS"])).skills), null, "two jobs are not a reason to learn something");
  assert.equal(learnFirst(count(companies(12, "DevOps Engineer", i => i ? ["Cybersecurity", "AWS"] : ["Cybersecurity"])).skills)?.name, "AWS", "a whole field is not advice");
});

test("endpoint: session, input, unknown careers and a failed read", async () => {
  const access: CareerDemandAccess = { demand: async (id, filters) => id === "devops" ? count(companies(12, "DevOps Engineer", () => ["Docker"]), filters) : null };
  const get = (query: string, authorize: () => Promise<CareerDemandAccess | null> = async () => access) => careerDemandHandlers(authorize).GET(new Request(`http://localhost:3000/api/v1/career-analysis/demand?${query}`));
  assert.equal((await get("career=devops", async () => null)).status, 401);
  assert.equal((await get("career=devops", async () => { throw new Error("down"); })).status, 503);
  assert.equal((await get("career=../x")).status, 400);
  assert.equal((await get("career=devops&other=1")).status, 400);
  assert.equal((await get("career=astronaut")).status, 404);
  assert.equal((await get("career=devops", async () => ({ demand: async () => { throw new Error("secret detail"); } }))).status, 503);
  const ok = await get("career=devops&mode=Remote");
  assert.equal(ok.status, 200); assert.equal((await ok.json()).jobs, 12);
});
