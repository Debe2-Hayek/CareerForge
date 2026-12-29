import assert from "node:assert/strict";
import { test } from "node:test";
import { roadmaps } from "./catalog";
import { monthLabel, monthlyPlan } from "./plan";

const topic = (id: string, hours = 4, kind = "core") => ({ id, title: id.toUpperCase(), kind, hours });
const sections = [{ title: "One", topics: [topic("a"), topic("b"), topic("extra", 4, "optional")] }, { title: "Two", topics: [topic("c", 12), topic("d")] }];
const base = { sections, marks: {}, weeklyHours: 7, today: "2027-01-01" }; // One hour a day.
const layout = (plan: ReturnType<typeof monthlyPlan>) => plan.months.map(month => [month.key, month.topics.map(item => item.id).join(",")]);

test("open core topics are laid out by the hours available", () => {
  const plan = monthlyPlan(base);
  assert.deepEqual(layout(plan), [["2027-01", "a,b,c,d"]]);
  assert.equal(plan.hours, 24); assert.equal(plan.topics, 4);
  assert.deepEqual(layout(monthlyPlan({ ...base, weeklyHours: 1 })), [["2027-01", "a"], ["2027-02", "b"], ["2027-03", ""], ["2027-04", ""], ["2027-05", "c"], ["2027-06", "d"]]);
});

test("a topic longer than a month is shown as going on", () => {
  assert.deepEqual(monthlyPlan({ ...base, weeklyHours: 1 }).months.map(month => month.underway), [null, null, "C", "C", null, null]);
});

test("the first month only has the days that are left, and years roll over", () => {
  assert.deepEqual(layout(monthlyPlan({ ...base, today: "2026-12-29" })), [["2026-12", ""], ["2027-01", "a,b,c,d"]]);
  assert.deepEqual(layout(monthlyPlan({ ...base, today: "2026-12-28" }))[0], ["2026-12", "a"], "four hours fit in the last four days");
  assert.equal(monthLabel("2026-12"), "December 2026");
});

test("ticks shorten the plan, a begun topic counts half, and more hours never make it longer", () => {
  assert.equal(monthlyPlan({ ...base, marks: { a: { state: "completed", via: null }, b: { state: "known", via: "Other" }, c: { state: "in_progress", via: null } } }).hours, 10);
  assert.deepEqual(monthlyPlan({ ...base, marks: Object.fromEntries(["a", "b", "c", "d"].map(id => [id, { state: "completed" as const, via: null }])) }).months, []);
  let before = Infinity;
  for (let weeklyHours = 1; weeklyHours <= 40; weeklyHours++) { const { months } = monthlyPlan({ ...base, weeklyHours }); assert.ok(months.length <= before); before = months.length; }
});

test("topics the profile shows are left out, unless the student has begun them", () => {
  const covered = { a: "Postgres", c: "React" };
  const plan = monthlyPlan({ ...base, covered, marks: { c: { state: "in_progress", via: null } } });
  assert.deepEqual(layout(plan), [["2027-01", "b,c,d"]]);
  assert.deepEqual(plan.covered, [{ id: "a", title: "A", skill: "Postgres" }]);
});

test("topics asked for in jobs can come first, the rest keep their order", () => {
  assert.deepEqual(layout(monthlyPlan({ ...base, first: new Set(["d", "b"]) })), [["2027-01", "b,d,a,c"]]);
});

test("every roadmap gives a finite plan that holds each open core topic once", () => {
  for (const roadmap of roadmaps) {
    const topics = roadmap.sections.map(section => ({ title: section.title, topics: section.topics.map(item => topic(item.id, 4, item.kind)) }));
    const ids = monthlyPlan({ ...base, sections: topics, weeklyHours: 6 }).months.flatMap(month => month.topics.map(item => item.id));
    assert.deepEqual(ids, topics.flatMap(section => section.topics.filter(item => item.kind === "core").map(item => item.id)), roadmap.id);
  }
});
