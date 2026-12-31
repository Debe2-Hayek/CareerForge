import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import { detectAdded, setAddedSkills } from "../added-skills";
import { AdminError } from "../admin/handlers";
import { checkSkill, taxonomyHandlers, type TaxonomyAccess } from "../admin/taxonomy-handlers";
import { groupListings } from "../career-analysis/demand";
import { titleRule } from "../career-analysis/job-titles";
import { analyseCareer, rankCareers } from "../career-analysis/score";
import { matchInput } from "../jobs/match";
import { detectSkills } from "../jobs/text-signals";
import { roleRoadmaps } from "../roadmaps/catalog";
import { courseArea, openCourses, searchCourses } from "../roadmaps/open-catalog";
import { canonicalSkill, sameSkill } from "../skill-match";
import { careerInputSchema, courseInputSchema, priorityFrom, type CareerSetting } from "./input";
import { allCareers, coursesWith, learnSkill } from "./model";

afterEach(() => setAddedSkills([]));
const accountant: CareerSetting = { id: "accountant-1a2b3c", own: true, hidden: false, title: "Accountant", tagline: "Keeps the books of a company.", field: "finance", titles: ["accountant"], priorities: {},
  skills: [{ name: "Accounting", priority: "critical" }, { name: "Excel", priority: "critical" }, { name: "IFRS", priority: "important" }, { name: "Python", priority: "optional" }] };
const change = (id: string, more: Partial<CareerSetting>): CareerSetting => ({ id, own: false, hidden: false, title: null, tagline: null, field: null, titles: [], skills: [], priorities: {}, ...more });
const careers = (...settings: CareerSetting[]) => allCareers({ careers: settings, courses: [] });

test("without changes every career is scored exactly as from its roadmap", () => {
  const skills = [{ name: "React", status: "verified" as const }, { name: "SQL", status: "self_declared" as const }];
  const list = careers();
  assert.equal(list.length, roleRoadmaps.length);
  for (const roadmap of roleRoadmaps) assert.deepEqual(analyseCareer(list.find(item => item.id === roadmap.id)!, skills, {}), analyseCareer(roadmap, skills, {}), roadmap.id);
});

test("a career an admin added is scored by its skills, and optional ones never lower the match", () => {
  const career = careers(accountant).find(item => item.id === accountant.id)!;
  const detail = analyseCareer(career, [{ name: "MS Excel", status: "verified" }, { name: "Accounting", status: "verified" }], {});
  assert.deepEqual([detail.roadmap, detail.score, detail.critical, detail.important], [false, 75, { done: 2, total: 2 }, { done: 0, total: 1 }]);
  assert.equal(analyseCareer(career, ["Accounting", "Excel", "IFRS"].map(name => ({ name, status: "verified" as const })), {}).score, 100);
  assert.equal(detail.topics.find(topic => topic.title === "Python")!.href, "/learning-roadmap/python");
  assert.equal(detail.topics.find(topic => topic.title === "IFRS")!.href, null, "no link to a lesson that does not exist");
  assert.equal(learnSkill("Auditing"), null, "not the cyber security roadmap");
  assert.ok(!("roadmap" in rankCareers([detail])[0]));
});

test("an admin can change the importance of a topic, add skills and hide a career", () => {
  const roadmap = roleRoadmaps.find(item => item.id === "frontend")!, topic = roadmap.sections[0].topics.find(item => item.kind === "core")!;
  const list = careers(change("frontend", { priorities: { [topic.id]: "optional" }, skills: [{ name: "Figma", priority: "important" }] }), change("backend", { hidden: true }));
  const before = analyseCareer(roadmap, [], {}), after = analyseCareer(list.find(item => item.id === "frontend")!, [], {});
  assert.equal(after.critical.total, before.critical.total - 1); assert.equal(after.important.total, before.important.total + 1);
  assert.equal(after.topics.find(item => item.title === "Figma")!.section, "Also asked for");
  assert.equal(list.find(item => item.id === "backend")!.hidden, true);
});

test("an added skill is found in job texts, by any spelling, as whole words", () => {
  setAddedSkills([{ name: "Odoo", spellings: ["Odoo ERP", "open erp"] }, { name: "C/AL", spellings: [] }]);
  assert.ok(detectSkills("You know Open  ERP and Excel in detail").includes("Odoo"));
  assert.deepEqual(detectAdded("Odoology, C/ALX"), []); assert.deepEqual(detectAdded("Experience with C/AL."), ["C/AL"]);
  assert.equal(canonicalSkill("odoo erp"), "Odoo"); assert.ok(sameSkill("OpenERP", "Odoo"));
  const input = matchInput({ name: "", headline: "Consultant", location: "", bio: "", education: "", project: "", skills: ["open ERP"] } as never, [], null, null);
  assert.ok(input.skills.includes("Odoo"), "the job search looks for the usual name");
  setAddedSkills([]); assert.equal(canonicalSkill("odoo erp"), "odoo erp");
});

test("a spelling cannot mean two skills", () => {
  assert.throws(() => checkSkill({ name: "postgres", spellings: [] }), /PostgreSQL/);
  assert.throws(() => checkSkill({ name: "Spreadsheets", spellings: ["ms excel"] }), /already means Excel/);
  assert.throws(() => checkSkill({ name: "Spreadsheets", spellings: ["Excel"] }), /already means Excel/);
  assert.throws(() => checkSkill({ name: "Standards", spellings: ["ifrs"] }), /already means IFRS/);
  assert.deepEqual(checkSkill({ name: "excel", spellings: ["Spreadsheets"] }), { name: "Excel", spellings: ["Spreadsheets"] });
  setAddedSkills([{ name: "Odoo", spellings: ["Odoo ERP"] }]);
  assert.throws(() => checkSkill({ name: "Tiny", spellings: ["odoo erp"] }), /already means Odoo/);
  assert.deepEqual(checkSkill({ name: "Odoo", spellings: ["Odoo ERP", "OpenERP"] }).spellings.length, 2);
});

test("jobs of an added career are found by its titles, and its own skills always count", () => {
  assert.ok(titleRule(["accountant"]).test("Senior Accountants (Beirut)")); assert.ok(!titleRule(["accountant"]).test("Accountancy teacher")); assert.ok(titleRule(["c++ developer"]).test("C++ Developer"));
  const row = { title: "Senior Accountant", company: "A", skills: ["Accounting", "Sales"], region: null, work_mode: null, experience_level: null };
  assert.deepEqual(groupListings([row], [{ id: "x", titles: ["accountant"], skills: ["Accounting"] }]).x[0].skills, ["Accounting"], "Sales is a general word here");
  assert.equal(groupListings([row]).x, undefined);
});

test("courses: added ones come first, hidden ones are gone, a new subject has its own group", () => {
  const hide = openCourses[0].url, list = coursesWith([{ url: "https://example.org/a", own: true, hidden: false, title: "Accounting basics", author: "Rana", topic: "Accounting" }, { url: hide, own: false, hidden: true, title: null, author: null, topic: null }]);
  assert.equal(list.length, openCourses.length); assert.equal(list[0].title, "Accounting basics"); assert.ok(!list.some(course => course.url === hide));
  assert.equal(courseArea("Accounting"), "other"); assert.equal(searchCourses({ area: "other", courses: list }).length, 1);
  assert.equal(learnSkill("Accounting", list), "/learning-roadmap/courses?q=Accounting");
});

test("what an admin sends is checked, with one clear message", () => {
  const { id: _id, priorities: _priorities, ...good } = accountant, message = (value: unknown) => careerInputSchema.safeParse(value).error?.issues[0].message;
  assert.equal(message(good), undefined);
  assert.match(message({ ...good, title: "" })!, /name is missing/); assert.match(message({ ...good, titles: [] })!, /at least one job title/); assert.match(message({ ...good, skills: good.skills.slice(0, 2) })!, /at least three/);
  assert.match(message({ ...good, skills: [...good.skills, { name: "MS Excel", priority: "optional" }] })!, /twice/);
  const course = { own: true, hidden: false, title: "A course", author: "", topic: "Accounting", url: "https://example.org" };
  assert.ok(courseInputSchema.safeParse(course).success);
  for (const url of ["http://example.org", "javascript:alert(1)", "https://a@example.org", ""]) assert.match(courseInputSchema.safeParse({ ...course, url }).error!.issues[0].message, /full link/);
  assert.deepEqual([priorityFrom(5, 10), priorityFrom(3, 10), priorityFrom(1, 10), priorityFrom(4, 4)], ["critical", "important", "optional", "important"]);
});

test("the endpoints refuse everyone else and unknown lists, topics, careers and courses", async () => {
  const calls: string[] = [], log = (name: string) => async (...values: unknown[]) => { calls.push(`${name} ${JSON.stringify(values)}`); return (name === "saveCareer" ? "id" : 3) as never; };
  const taxonomy = Object.fromEntries(["saveCareer", "deleteCareer", "suggestions", "saveSkill", "deleteSkill", "inJobs", "saveCourse", "deleteCourse"].map(name => [name, log(name)])) as unknown as TaxonomyAccess;
  const free = (() => false) as never, admin = taxonomyHandlers(async () => ({ userId: "a", taxonomy }), free), nobody = taxonomyHandlers(async () => null, free);
  const ask = (method: string, body: unknown, origin = "http://localhost:3000") => new Request("http://localhost:3000/api/v1/admin/taxonomy/careers", { method, headers: { origin, host: "localhost:3000", "content-type": "application/json" }, body: JSON.stringify(body) });
  for (const method of ["PUT", "DELETE", "POST"] as const) { assert.equal((await nobody[method](ask(method, {}), "careers")).status, 403); assert.equal((await admin[method](ask(method, {}, "https://evil.example"), "careers")).status, 403); assert.equal((await admin[method](ask(method, {}), "users")).status, 404); }
  const builtIn = { own: false, hidden: false, skills: [], priorities: {} };
  assert.equal((await admin.PUT(ask("PUT", { id: "frontend", ...builtIn, priorities: { nothing: "critical" } }), "careers")).status, 400);
  assert.equal((await admin.PUT(ask("PUT", { id: "python", ...builtIn }), "careers")).status, 404, "a skill roadmap is not a career");
  assert.equal((await admin.PUT(ask("PUT", builtIn), "careers")).status, 404);
  assert.equal((await admin.PUT(ask("PUT", { own: false, hidden: true, url: "https://example.org/unknown" }), "courses")).status, 404);
  assert.equal((await admin.PUT(ask("PUT", { own: true, hidden: false, title: "Copy", author: "", topic: "SQL", url: openCourses.find(course => course.url.startsWith("https://") && new URL(course.url).href === course.url)!.url }), "courses")).status, 400);
  assert.equal((await admin.POST(ask("POST", { words: ["a"] }), "careers")).status, 400);
  assert.deepEqual(calls, []);
  assert.equal((await admin.PUT(ask("PUT", { id: "frontend", ...builtIn, hidden: true }), "careers")).status, 200);
  assert.equal((await admin.DELETE(ask("DELETE", { id: "Excel" }), "skills")).status, 200);
  assert.match(calls[1], /deleteSkill \["Excel",false\]/, "a skill the code knows stays on the jobs");
  const down = await taxonomyHandlers(async () => ({ userId: "a", taxonomy: { ...taxonomy, saveSkill: async () => { throw new AdminError("TAKEN", "Taken", 409); } } }), free).PUT(ask("PUT", { name: "Odoo", spellings: [] }), "skills");
  assert.equal(down.status, 409);
});
