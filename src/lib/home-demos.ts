import type { Course, DegreePlan } from "./academic/model";
import { expectedPath, prepare, simulate, termAt, termName } from "./academic/simulate";
import { analyseCareer } from "./career-analysis/score";
import { roleRoadmaps } from "./roadmaps/catalog";

/* Answers of the product's real rules for an invented student, shown on the homepage. */

const course = (code: string, name: string, over: Partial<Course> = {}): Course => ({ id: code, revision: "", code, name, credits: 3, status: "planned", grade: null, term: null, kind: "required", teaches: [], requires: [], offered: [], ...over });
const samplePlan: DegreePlan = { program: "BS Computer Science", institution: "", requiredCredits: 1, scale: "100", passMark: 60, repeatRule: "last", targetCareer: null, termCredits: 15, summerCredits: 0 };
export type GraduationDemo = { end: string; courses: { code: string; name: string; note: string; end: string; delay: number; chain: string[] }[] };

/** "I fail this course": every answer comes from the Graduation simulator's own code, worked out before the page is sent. */
export function graduationDemo(today: Date): GraduationDemo {
  const courses = [course("CS201", "Data Structures", { status: "current" }), course("CS320", "Database Systems", { requires: ["CS201"] }), course("CS330", "Software Engineering"), course("CS499", "Senior Project", { requires: ["CS320"] })];
  const ready = prepare(courses, samplePlan, termAt(today)), expected = expectedPath(ready);
  return { end: termName(expected.path.end), courses: courses.map(item => {
    const result = simulate(ready, expected, new Map([[item, "fail"]]));
    return { code: item.code, name: item.name, note: item.requires.length ? `needs ${item.requires.join(", ")}` : item.status === "current" ? "taking now" : "needs nothing first", end: termName(result.path.end), delay: result.delay, chain: result.delay ? result.chain.map(step => step.course.code) : [] };
  }) };
}

/** A real career roadmap compared with an invented student's skills, by the same code as Career analysis. */
export function careerDemo() {
  const roadmap = roleRoadmaps.find(item => item.id === "frontend") ?? roleRoadmaps[0];
  const skills = [{ name: "React", status: "verified" as const }, ...["HTML", "CSS", "JavaScript", "Git", "TypeScript"].map(name => ({ name, status: "self_declared" as const }))];
  const detail = analyseCareer(roadmap, skills, {}), core = detail.topics.filter(topic => topic.priority === "critical");
  return { title: detail.title, have: detail.topics.filter(topic => topic.priority !== "optional" && topic.evidence !== "none").sort((a, b) => Number(b.evidence === "proven") - Number(a.evidence === "proven")).slice(0, 3).map(topic => ({ title: topic.title, proven: topic.evidence === "proven" })), missing: core.filter(topic => topic.evidence === "none").slice(0, 3).map(topic => topic.title), total: core.length, done: detail.critical.done };
}
