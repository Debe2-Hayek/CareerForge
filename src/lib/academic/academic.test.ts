import assert from "node:assert/strict";
import test from "node:test";
import { coveringName, type CareerTopic } from "@/lib/career-analysis/score";
import { roleRoadmaps } from "@/lib/roadmaps/catalog";
import { suggestedSkills, suggestTeaches } from "./course-skills";
import { courseSchema, degreeProgress, gradeValue, planSchema, recommendCourses, resultOf, termOrder, type Course, type DegreePlan } from "./model";
import { readCourseList } from "./paste";

const plan = (over: Partial<DegreePlan> = {}): DegreePlan => ({ program: "BS Computer Science", institution: "", requiredCredits: 100, scale: "100", passMark: 60, repeatRule: "last", targetCareer: null, termCredits: 15, summerCredits: 0, ...over });
let n = 0;
const course = (over: Partial<Course> = {}): Course => ({ id: `c${++n}`, revision: "r", code: `CS${100 + n}`, name: "Course", credits: 3, status: "passed", grade: null, term: "Fall 2025", kind: "required", teaches: [], requires: [], offered: [], ...over });
const topic = (title: string, priority: CareerTopic["priority"] = "critical", evidence: CareerTopic["evidence"] = "none"): CareerTopic => ({ id: title, title, priority, evidence, section: "", detail: "", href: `/t/${title}` });

test("only passed credits count, once per course, and the total never passes 100%", () => {
  const seen = degreeProgress([
    course({ code: "A", status: "failed", grade: "40", term: "Fall 2024" }), course({ code: "A", grade: "75", term: "Fall 2025" }), course({ code: "A", grade: "80", term: "Spring 2026" }),
    course({ status: "failed" }), course({ status: "withdrawn" }), course({ status: "current", credits: 4 }), course({ status: "planned", credits: 5 })
  ], plan());
  assert.deepEqual([seen.earned, seen.current, seen.planned, seen.left, seen.unplanned, seen.percent], [3, 4, 5, 97, 88, 3]);
  const done = degreeProgress([course({ credits: 60 }), course({ credits: 60 }), course({ status: "planned", credits: 9 })], plan());
  assert.deepEqual([done.percent, done.left, done.bars.planned], [100, 0, 0]);
  assert.equal(degreeProgress([course({ credits: 60 }), course({ credits: 39.9 })], plan()).percent, 99, "not finished is never shown as 100%");
  const empty = degreeProgress([], plan());
  assert.deepEqual([empty.percent, empty.average, empty.termsLeft], [0, null, null]);
});

test("zero or impossible required credits are refused, so nothing is divided by zero", () => {
  for (const requiredCredits of [0, -3, 601, NaN]) assert.equal(planSchema.safeParse(plan({ requiredCredits })).success, false);
  assert.equal(planSchema.safeParse(plan({ scale: "20", passMark: 60 })).success, false);
  assert.equal(planSchema.safeParse(plan({ scale: "letter", passMark: 1.7 })).success, true);
});

test("the grade decides pass or fail on every scale", () => {
  assert.equal(resultOf({ status: "passed", grade: "59" }, plan()), "failed");
  assert.equal(resultOf({ status: "failed", grade: "60" }, plan()), "passed");
  assert.equal(resultOf({ status: "passed", grade: "9.75" }, plan({ scale: "20", passMark: 10 })), "failed");
  assert.equal(resultOf({ status: "passed", grade: "C-" }, plan({ scale: "letter", passMark: 2 })), "failed");
  assert.equal(resultOf({ status: "passed", grade: null }, plan()), "passed", "a transfer credit has no grade");
  assert.equal(gradeValue("85", "20"), null); assert.equal(gradeValue("B+", "100"), null);
});

test("the average is weighted by credits and follows the repeat rule", () => {
  const courses = [course({ code: "A", grade: "50", term: "Fall 2024" }), course({ code: "A", grade: "90", term: "Fall 2025" }), course({ code: "A", grade: "70", term: "Spring 2026" }), course({ code: "B", grade: "80", credits: 1 }), course({ code: "C", grade: null })];
  const average = (repeatRule: DegreePlan["repeatRule"]) => degreeProgress(courses, plan({ repeatRule })).average;
  assert.equal(average("last"), (70 * 3 + 80) / 4); assert.equal(average("best"), (90 * 3 + 80) / 4); assert.equal(average("all"), ((50 + 90 + 70) * 3 + 80) / 10);
});

test("terms are in calendar order and the pace needs two finished terms", () => {
  assert.ok(termOrder("Spring 2026") > termOrder("Fall 2025") && termOrder("Fall 2026") > termOrder("Summer 2026"));
  const seen = degreeProgress([course({ credits: 15, term: "Fall 2025" }), course({ credits: 12, term: "Spring 2026" }), course({ credits: 3, term: "Summer 2026" }), course({ status: "current", credits: 10, term: "Fall 2026" }), course({ status: "planned", term: null })], plan());
  assert.deepEqual(seen.terms.map(item => item.term), ["Fall 2025", "Spring 2026", "Summer 2026", "Fall 2026", null]);
  assert.deepEqual([seen.perTerm, seen.termsLeft], [14, 5], "60 credits left after this term at 13.5 a term");
  const failed = degreeProgress([course({ credits: 15 }), course({ credits: 15, status: "failed", term: "Spring 2026" })], plan());
  assert.deepEqual([failed.perTerm, failed.termsLeft], [8, 12], "a failed term slows the pace");
});

test("recommendations come only from gaps, and prerequisites are respected", () => {
  const topics = [topic("SQL"), topic("Containers with Docker", "important"), topic("Git", "critical", "profile"), topic("Statistics", "optional"), topic("Kubernetes")];
  const intro = course({ code: "CS1", status: "planned", name: "Intro" }), db = course({ code: "CS2", status: "planned", teaches: ["SQL"], requires: ["CS1"] }), cloud = course({ code: "CS3", status: "planned", teaches: ["Docker"] });
  const other = course({ code: "CS4", status: "planned", teaches: ["Git", "Statistics", "Painting"] });
  const seen = recommendCourses([intro, db, cloud, other], plan(), topics);
  assert.deepEqual(seen.suggestions.map(item => [item.course.code, item.waitsFor, item.opens]), [["CS3", [], []], ["CS1", [], ["CS2"]], ["CS2", ["CS1"], []]]);
  assert.deepEqual(seen.suggestions[0].covers, [{ title: "Containers with Docker", priority: "important" }]);
  assert.deepEqual(seen.uncovered.map(item => item.title), ["Kubernetes"]);
  const later = recommendCourses([{ ...intro, status: "passed" }, { ...db, status: "passed" }, cloud], plan(), topics);
  assert.deepEqual([later.suggestions.map(item => item.course.code), later.closedByCourses], [["CS3"], 1], "a passed course closes its gap");
  const circle = recommendCourses([course({ code: "X", status: "planned", requires: ["Y"], teaches: ["SQL"] }), course({ code: "Y", status: "planned", requires: ["X"] })], plan(), topics);
  assert.equal(circle.suggestions.length, 2, "a circle of prerequisites does not hang");
  assert.equal(recommendCourses([course({ status: "failed", teaches: ["SQL"] })], plan(), topics).suggestions[0].repeat, true);
});

test("every suggested skill matches a topic of a real career roadmap", () => {
  const titles = roleRoadmaps.flatMap(roadmap => roadmap.sections.flatMap(section => section.topics.map(item => item.title)));
  assert.deepEqual(suggestedSkills.filter(skill => !titles.some(title => coveringName(skill, title))), []);
  assert.ok(suggestTeaches("Database Systems").includes("SQL"));
  assert.ok(suggestTeaches("Réseaux informatiques").includes("DNS"));
  assert.ok(!suggestTeaches("Neural Networks").includes("DNS"));
  assert.deepEqual(suggestTeaches("Arabic Literature"), []);
});

test("a pasted list is read; what is unclear is handed back", () => {
  const { courses, unread } = readCourseList(["Fall 2024", "CS 201\tData Structures\t3\t85", "MATH210 Linear Algebra 3 55", "Spring 2024-2025", "CS310, Database Systems, 3, In progress", "ENG101 English I 2 W", "CS499 Senior Project 6", "CS420 Networks 3 90 Fall 2026", "Total credits earned", "PHYS 101"].join("\n"), plan());
  assert.deepEqual(courses.map(item => [item.code, item.name, item.credits, item.grade, item.status, item.term]), [
    ["CS201", "Data Structures", 3, "85", "passed", "Fall 2024"], ["MATH210", "Linear Algebra", 3, "55", "failed", "Fall 2024"], ["CS310", "Database Systems", 3, null, "current", "Spring 2025"],
    ["ENG101", "English I", 2, null, "withdrawn", "Spring 2025"], ["CS499", "Senior Project", 6, null, "planned", "Spring 2025"], ["CS420", "Networks", 3, "90", "passed", "Fall 2026"]
  ]);
  assert.deepEqual(unread, ["Total credits earned", "PHYS 101"]);
  assert.equal(readCourseList("CS101 Programming 1 3 A-", plan({ scale: "letter", passMark: 1 })).courses[0]?.grade, "A-");
});

test("course input is cleaned and checked", () => {
  const input = { ...course({ code: "cs-101" }), requires: ["cs 100", "CS100"], teaches: ["SQL", "sql"] } as Partial<Course>; delete input.id; delete input.revision;
  const parsed = courseSchema.parse(input);
  assert.deepEqual([parsed.code, parsed.requires, parsed.teaches.length], ["CS101", ["CS100"], 1]);
  for (const bad of [{ credits: 61 }, { credits: 2.55 }, { name: " " }, { term: "Fall 1999" }, { status: "planned", grade: "80" }, { requires: ["CS101"] }, { user_id: "x" }]) assert.equal(courseSchema.safeParse({ ...input, ...bad }).success, false, JSON.stringify(bad));
});
