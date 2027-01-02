import assert from "node:assert/strict";
import { test } from "node:test";
import type { CandidateInput } from "@/lib/cv-analysis/score";
import { builderDataSchema, builderStateSchema } from "@/lib/portfolio-site";
import { cvFromProfile, ownCv, withCv } from "./cv-source";
import { finalCv, tailoredSchema, type AgentFact } from "./model";
import { buildCv, candidateChanges, entriesOf, rewordingProblem, tailorSchema } from "./tailor";

const cv = builderDataSchema.parse({
  name: "Rana Haddad", role: "Student", summary: "Student.", email: "rana@example.com", phone: "70 000 000",
  experience: [
    { company: "Areeba", title: "Backend Intern", period: "2024", bullets: ["Helped the support desk with tickets.", "Built 2 REST endpoints in Python for the payments team."] },
    { company: "Bookshop", title: "Cashier", period: "2022", bullets: ["Served customers and kept the accounts in Excel."] }
  ],
  projects: [{ name: "Weather page", description: "A page with HTML and CSS." }, { name: "Library", description: "A Python and SQL app for lending books." }],
  skills: ["HTML", "Python", "SQL"], education: [{ school: "LU", degree: "BS Computer Science", period: "2025" }]
});
const entries = entriesOf(cv), [intern, cashier] = entries;
const original = intern.lines[1];

test("a rewording may use only what its own entry says", () => {
  assert.equal(rewordingProblem(intern, original, "Developed 2 REST endpoints in Python for the payments team."), null);
  for (const after of [
    "Developed 2 REST endpoints in Python and Docker for the payments team.", // a skill from the posting
    "Developed 5 REST endpoints in Python for the payments team.", // another number
    "Developed REST endpoints in Python for the payments team.", // a number lost
    "Developed 2 REST endpoints for the payments team.", // the skill lost
    "Developed 2 REST endpoints in Python for Google.", // somebody else's name
    "Developed 2 REST endpoints in Python, improving reliability.", // an invented result
    "Expert who built 2 REST endpoints in Python for the payments team.",
    "Built 2 REST endpoints in Python for the payments team and kept the accounts in Excel.", // a fact of another job
    `Built 2 REST endpoints in Python for the payments team. ${"The payments team used them. ".repeat(6)}`
  ]) assert.ok(rewordingProblem(intern, original, after), after);
});

test("the CV is always complete: refused and forgotten lines stay as they were", () => {
  const answer = tailorSchema.parse({ entries: [
    { id: intern.id, lines: [{ line: 2, text: "Developed 2 REST endpoints in Python for the payments team." }, { line: 2, text: "Twice." }, { line: 9, text: "Nowhere." }, null, { nonsense: 1 }] },
    { id: cashier.id, lines: [{ line: 1, text: "Managed 40 people with Docker." }] }, { id: "c99", lines: [{ line: 1, text: "Ghost." }] }
  ] });
  const { changes, refused } = candidateChanges(entries, answer);
  assert.deepEqual([changes.length, refused], [1, 1]);
  const made = { ...buildCv(cv, entries, answer, changes, ["Python", "SQL", "Docker"]), own: [], refused };
  assert.ok(tailoredSchema.safeParse(made).success);
  assert.deepEqual(made.cv.experience[0].bullets, ["Developed 2 REST endpoints in Python for the payments team.", "Helped the support desk with tickets."]);
  assert.deepEqual(made.cv.experience[1], cv.experience[1]);
  assert.deepEqual(made.cv.projects.map(item => item.name), ["Library", "Weather page"]);
  assert.deepEqual(made.cv.skills, ["Python", "SQL", "HTML"]);
  for (const key of ["name", "email", "phone", "education"] as const) assert.deepEqual(made.cv[key], cv[key]);
  assert.equal(made.moved.length, 3);
  // The student keeps their own line, in its new place.
  const mine = finalCv(made, { headline: "Backend student", summary: "" }, [0]);
  assert.deepEqual([mine.experience[0].bullets[0], mine.role, mine.summary], [original, "Backend student", "Student."]);
  assert.equal(made.cv.experience[0].bullets[0], "Developed 2 REST endpoints in Python for the payments team.", "the stored CV is not touched");
  assert.equal(cv.experience[0].bullets[1], original);
});

test("a reworded project follows the project when it moves", () => {
  const library = entries.find(entry => entry.title === "Library")!;
  const answer = { entries: [{ id: library.id, lines: [{ line: 1, text: "Built a Python and SQL app for lending books." }] }] };
  const { changes } = candidateChanges(entries, answer);
  const made = { ...buildCv(cv, entries, answer, changes, ["Python"]), own: [], refused: 0 };
  assert.equal(made.cv.projects[0].description, "Built a Python and SQL app for lending books.");
  assert.equal(finalCv(made, { headline: "", summary: "" }, [0]).projects[0].description, "A Python and SQL app for lending books.");
});

test("the invented example person is never used; without a CV one is made from the profile", () => {
  const draft = (data: object) => builderStateSchema.parse({ data });
  assert.equal(ownCv(draft({ ...cv, email: "Sara.Khoury@email.com" })), null);
  assert.equal(ownCv(draft({ name: "Rana" })), null);
  assert.equal(ownCv(null), null);
  assert.equal(ownCv(draft(cv))?.name, "Rana Haddad");
  const made = cvFromProfile({ name: "Rana", email: "r@example.com", location: "Beirut", headline: "Student", bio: "I like APIs.", project: "Library app: Lends books with Python.", skills: ["Python"], languages: ["Arabic (Native)"], experience: [{ role: "Intern", company: "Areeba", period: "2024", description: "Built endpoints. Wrote tests." }], education: [] });
  assert.deepEqual([made.experience[0].bullets, made.projects[0]], [["Built endpoints.", "Wrote tests."], { name: "Library app", description: "Lends books with Python." }]);
});

test("facts of the CV and the profile are joined without telling one job twice", () => {
  const facts: Omit<AgentFact, "id">[] = [{ kind: "experience", text: "Backend Intern at Areeba, Jun 2024. Endpoints." }, { kind: "skill", text: "Skill: Python (Verified)" }];
  const candidate: CandidateInput = { headline: "", skills: [{ name: "Python", status: "verified" }], project: "", checkable: [], experience: [], education: [] };
  const both = withCv(cv, { candidate, facts });
  const work = both.facts.filter(fact => fact.kind === "experience").map(fact => fact.text);
  assert.equal(work.length, 2); assert.match(work[0], /REST endpoints in Python/);
  assert.deepEqual(both.candidate.skills.map(skill => `${skill.name} ${skill.status}`), ["Python verified", "HTML self_declared", "SQL self_declared"]);
  assert.equal(both.facts.filter(fact => fact.text.includes("rana@example.com")).length, 0, "contact details are not facts");
});
