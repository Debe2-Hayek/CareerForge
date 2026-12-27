import assert from "node:assert/strict";
import test from "node:test";
import type { Course, DegreePlan } from "./model";
import { expectedPath, movedWishes, prepare, simulate, termAt, termName, type Path, type Prepared, type WhatIf } from "./simulate";

const fall26 = 2026 * 4 + 3, base: DegreePlan = { program: "BS", institution: "", requiredCredits: 1, scale: "100", passMark: 60, repeatRule: "last", targetCareer: null, termCredits: 15, summerCredits: 0 };
const c = (code: string, over: Partial<Course> = {}): Course => ({ id: code, revision: "r", code, name: `Course ${code}`, credits: 3, status: "planned", grade: null, term: null, kind: "required", teaches: [], requires: [], offered: [], ...over });
const run = (courses: Course[], over: Partial<DegreePlan> = {}, changes: Record<string, WhatIf> = {}) => {
  const ready = prepare(courses, { ...base, ...over }, fall26), expected = expectedPath(ready);
  return { ready, expected, end: termName(expected.path.end), result: simulate(ready, expected, new Map(Object.entries(changes).map(([code, kind]) => [courses.find(course => course.code === code)!, kind]))) };
};

test("days belong to the right term", () => {
  assert.deepEqual(["2026-12-27", "2027-01-10", "2027-05-31", "2027-06-01", "2027-09-01"].map(day => termName(termAt(new Date(day)))), ["Fall 2026", "Spring 2027", "Spring 2027", "Summer 2027", "Fall 2027"]);
});

test("a chain of prerequisites sets the date, and failing its start moves everything behind it", () => {
  const { end, result } = run([c("A"), c("B", { requires: ["A"] }), c("C", { requires: ["B"] }), c("FREE")], {}, { A: "fail" });
  assert.equal(end, "Spring 2028");
  assert.deepEqual([termName(result.path.end), result.delay, result.full], ["Fall 2028", 1, false]);
  assert.deepEqual(result.chain.map(item => [item.course.code, termName(item.before), termName(item.after)]), [["A", "Spring 2027", "Fall 2027"], ["B", "Fall 2027", "Spring 2028"], ["C", "Spring 2028", "Fall 2028"]]);
  assert.deepEqual(result.path.terms[0].steps.map(step => [step.course.code, step.failed]).sort(), [["A", true], ["FREE", false]]);
});

test("a course with room can slip without moving graduation", () => {
  const { expected, result } = run([c("A"), c("B", { requires: ["A"] }), c("FREE")], {}, { FREE: "later" });
  assert.equal(result.delay, 0);
  const slip = [...expected.slips].map(([course, ends]) => [course.code, ends.later > expected.path.end, ends.fail > expected.path.end]);
  assert.deepEqual(slip, [["A", true, true], ["B", true, true], ["FREE", false, false]]);
});

test("a course offered only in Fall costs a full year", () => {
  const { end, result } = run([c("A", { offered: ["Fall"] })], {}, { A: "fail" });
  assert.equal(end, "Fall 2027");
  assert.deepEqual([termName(result.path.end), result.delay, result.seasonal.map(course => course.code)], ["Fall 2028", 2, ["A"]]);
});

test("Summer helps only when it is on, or when the student planned the course there", () => {
  const chain = [c("A"), c("B", { requires: ["A"] })];
  assert.equal(run(chain).end, "Fall 2027"); assert.equal(run(chain, { summerCredits: 6 }).end, "Summer 2027");
  assert.equal(run([c("A", { term: "Summer 2027" })]).end, "Summer 2027");
  assert.deepEqual(run([c("A", { offered: ["Summer"] })], {}).ready.noTerm.map(course => course.code), ["A"]);
});

test("full terms push courses on, and credits without a course yet are counted", () => {
  const six = ["A", "B", "C", "D", "E", "F"].map(code => c(code));
  assert.equal(run(six).end, "Fall 2027"); assert.equal(run(six, { termCredits: 18 }).end, "Spring 2027");
  assert.equal(run(six, { termCredits: 18 }, { A: "fail" }).result.delay, 1);
  const open = run([c("A")], { requiredCredits: 33 });
  assert.deepEqual([open.ready.open, open.end, open.expected.path.terms.map(item => item.open)], [30, "Spring 2028", [12, 15, 3]]);
  assert.equal(run([c("BIG", { credits: 20 })]).end, "Spring 2027", "a course over the limit gets its own term");
  assert.equal(run([c("A"), c("B"), c("C"), c("D"), c("E"), c("Z", { requires: ["A"] })], {}, { B: "fail" }).result.full, false);
});

test("current, repeated and dropped courses", () => {
  const now = c("A", { status: "current", term: "Fall 2026" });
  const next = c("B", { requires: ["A"] });
  assert.equal(run([now, next]).end, "Spring 2027");
  assert.equal(termName(run([now, next], {}, { A: "fail" }).result.path.end), "Fall 2027");
  assert.equal(termName(run([now, next], {}, { A: "later" }).result.path.end), "Fall 2027");
  assert.equal(run([c("A", { status: "failed", term: "Spring 2026" })]).end, "Spring 2027", "a failed required course comes back");
  assert.equal(run([c("A", { status: "failed", kind: "elective" })]).ready.nodes.length, 0);
  assert.equal(run([c("A", { status: "failed", kind: "elective" }), next]).ready.nodes.length, 2, "unless another course needs it");
  assert.equal(run([c("A", { status: "passed" }), next]).ready.nodes.length, 1);
  assert.deepEqual(run([c("A", { term: "Fall 2026" })]).ready.started.map(course => course.code), ["A"]);
});

test("circles, unknown prerequisites and impossible wishes are named, not hidden", () => {
  const circle = run([c("A", { requires: ["B"] }), c("B", { requires: ["C"] }), c("C", { requires: ["B"] })]).ready.circle.map(course => course.code).sort();
  assert.deepEqual(circle, ["B", "C"]);
  assert.deepEqual(run([c("A", { requires: ["X1"] })]).ready.missing.map(item => [item.code, item.by[0].code]), [["X1", "A"]]);
  const { ready, expected } = run([c("A", { term: "Spring 2027" }), c("B", { requires: ["A"], term: "Spring 2027" }), c("F", { offered: ["Fall"], term: "Spring 2027" })]);
  assert.deepEqual(movedWishes(ready, expected).map(item => [item.course.code, item.reason]), [["B", "it needs A first"], ["F", "it is only offered in Fall"]]);
});

/** Small numbers that repeat, so a failure can be run again. */
function random(seed: number) { return () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }; }
function randomPlan(next: () => number, size: number) {
  const seasons = [[], [], [], ["Fall"], ["Spring"], ["Fall", "Spring"]] as Course["offered"][];
  const courses = Array.from({ length: size }, (_, i) => c(`C${i}`, { credits: 1 + Math.floor(next() * 5), offered: seasons[Math.floor(next() * 6)], status: next() < .15 ? "current" : "planned", requires: Array.from({ length: i }, (_, j) => `C${j}`).filter(() => next() < 1.6 / size) }));
  return { courses, plan: { ...base, requiredCredits: 1 + Math.floor(next() * 90), termCredits: 5 + Math.floor(next() * 10), summerCredits: next() < .3 ? 6 : 0 } };
}
function checkPath(path: Path, ready: Prepared) {
  const passed = new Map<Course, number>();
  for (const item of path.terms) for (const step of item.steps) if (!step.failed) { assert.ok(!passed.has(step.course)); passed.set(step.course, item.term); }
  assert.equal(passed.size, ready.nodes.length, "every course is placed once");
  assert.equal(path.terms.reduce((sum, item) => sum + item.open, 0), ready.open);
  for (const item of path.terms) {
    if (item.term > ready.now && item.steps.length + Number(item.open > 0) > 1) assert.ok(item.credits <= (item.term % 4 === 2 ? 6 : ready.plan.termCredits), "never over the limit");
    for (const { course, failed } of item.steps) if (course.status === "planned") {
      if (course.offered.length) assert.ok((course.offered as string[]).includes(termName(item.term).split(" ")[0]));
      for (const code of course.requires) { const needed = [...passed].find(([other]) => other.code === code)!; assert.ok(needed[1] < item.term, `${course.code} waits for ${code}${failed ? " also when it is failed" : ""}`); }
    }
  }
}

test("300 random plans: every path obeys the rules and no slip ever brings graduation forward", () => {
  const next = random(7);
  for (let i = 0; i < 300; i++) {
    const { courses, plan } = randomPlan(next, 3 + Math.floor(next() * 12)), ready = prepare(courses, plan, fall26), expected = expectedPath(ready);
    checkPath(expected.path, ready);
    const pair = courses.slice(0, 2), result = simulate(ready, expected, new Map(pair.map((course, j) => [course, j ? "later" : "fail"])));
    checkPath(result.path, ready);
    assert.ok(result.path.end >= expected.path.end);
    for (const ends of expected.slips.values()) assert.ok(ends.fail >= expected.path.end && ends.later >= expected.path.end);
  }
});

test("200 courses are placed quickly enough to answer while someone clicks", () => {
  const { courses, plan } = randomPlan(random(3), 200), start = performance.now(), ready = prepare(courses, plan, fall26);
  checkPath(expectedPath(ready).path, ready);
  assert.ok(performance.now() - start < 6000, `${performance.now() - start} ms`);
});

test("on 200 small plans the date is the earliest one possible, compared with trying everything", () => {
  const next = random(11);
  for (let i = 0; i < 200; i++) {
    const { courses, plan } = randomPlan(next, 4 + Math.floor(next() * 5)), planned = courses.map(course => ({ ...course, status: "planned" as const }));
    const needs = planned.map(course => course.requires.reduce((all, code) => all | 1 << Number(code.slice(1)), 0)), all = (1 << planned.length) - 1;
    let reached = new Set([0]), term = fall26;
    while (!reached.has(all)) {
      const limit = ++term % 4 === 2 ? plan.summerCredits : plan.termCredits, season = termName(term).split(" ")[0], after = new Set<number>();
      if (term % 4 === 0) continue;
      for (const done of reached) {
        const can = planned.flatMap((course, n) => !(done >> n & 1) && !(needs[n] & ~done) && (!course.offered.length || (course.offered as string[]).includes(season)) ? [n] : []);
        for (let pick = 0; pick < 1 << can.length; pick++) { const chosen = can.filter((_, k) => pick >> k & 1); if (chosen.reduce((sum, n) => sum + planned[n].credits, 0) <= limit) after.add(chosen.reduce((sum, n) => sum | 1 << n, done)); }
      }
      reached = after;
    }
    assert.equal(expectedPath(prepare(planned, { ...plan, requiredCredits: 1 }, fall26)).path.end, term, `plan ${i}`);
  }
});
