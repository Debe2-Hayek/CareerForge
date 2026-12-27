import { z } from "zod";
import type { CareerTopic } from "@/lib/career-analysis/score";
import { coveringName } from "@/lib/career-analysis/score";

/*
 * Academic planner (report M3): degree progress and course priorities. Plain rules, no AI.
 *  - Credits count once per course, when any attempt was passed. Failed, withdrawn and unfinished ones earn nothing.
 *  - With a grade, the pass mark decides. Without one (transfer, pass/fail), the student's own word does.
 *  - Recommended courses come only from gaps of the chosen career that the student's own remaining courses can close.
 */
export const courseStatuses = ["planned", "current", "passed", "failed", "withdrawn"] as const;
export type CourseStatus = (typeof courseStatuses)[number];
export const scales = { "100": { label: "Out of 100", max: 100, pass: 60 }, "20": { label: "Out of 20", max: 20, pass: 10 }, "4": { label: "Out of 4.0", max: 4, pass: 1 }, letter: { label: "Letters (A to F)", max: 4, pass: 1 } } as const;
export type Scale = keyof typeof scales;
const letters: Record<string, number> = { "A+": 4, A: 4, "A-": 3.7, "B+": 3.3, B: 3, "B-": 2.7, "C+": 2.3, C: 2, "C-": 1.7, "D+": 1.3, D: 1, "D-": .7, F: 0 };
export const offerSeasons = ["Fall", "Spring", "Summer"] as const;
export const seasons = ["Winter", "Spring", "Summer", "Fall"] as const;

export const cleanCode = (value: string) => value.toUpperCase().replace(/[^A-Z0-9]/g, "");
const line = (max: number) => z.string().transform(value => value.replace(/\s+/g, " ").trim()).pipe(z.string().max(max));
const code = z.string().max(40).transform(cleanCode).pipe(z.string().max(12));
const half = (max: number, min = 0) => z.number().min(min).max(max).refine(value => Number.isInteger(value * 10), "Use at most one decimal.");
export const planSchema = z.object({
  program: line(160).pipe(z.string().min(1)), institution: line(160).default(""), requiredCredits: half(600, .5), scale: z.enum(Object.keys(scales) as [Scale, ...Scale[]]),
  passMark: z.number().min(0).refine(value => Number.isInteger(Math.round(value * 1e6) / 1e4)), repeatRule: z.enum(["last", "best", "all"]), targetCareer: z.string().regex(/^[a-z0-9-]{1,60}$/).nullable(),
  /** The most credits in a Fall or Spring term, and in a Summer (0: no Summer courses). */
  termCredits: half(60, 1).default(15), summerCredits: half(60).default(0)
}).strict().refine(plan => plan.passMark <= scales[plan.scale].max, { message: "The pass mark is higher than the best grade." });
export type DegreePlan = z.infer<typeof planSchema>;

export const courseSchema = z.object({
  code: code.default(""), name: line(160).pipe(z.string().min(1)), credits: half(60), status: z.enum(courseStatuses),
  grade: z.string().trim().toUpperCase().regex(/^(\d{1,3}(\.\d{1,2})?|[ABCD][+-]?|F)$/).nullable(), term: z.string().regex(/^(Winter|Spring|Summer|Fall) 20\d{2}$/).nullable(),
  kind: z.enum(["required", "elective"]), teaches: z.array(line(60).pipe(z.string().min(1))).max(12).transform(items => [...new Map(items.map(item => [item.toLowerCase(), item])).values()]), requires: z.array(code.pipe(z.string().min(1))).max(8).transform(items => [...new Set(items)]),
  /** The terms it runs in. Empty: every term. */
  offered: z.array(z.enum(offerSeasons)).max(3).transform(items => offerSeasons.filter(item => items.includes(item))).default([])
}).strict().refine(course => course.grade === null || course.status === "passed" || course.status === "failed", { message: "A grade needs a finished course." })
  .refine(course => !course.code || !course.requires.includes(course.code), { message: "A course cannot require itself." });
export type CourseFields = z.infer<typeof courseSchema>;
export type Course = CourseFields & { id: string; revision: string };

/** A grade as a number on the plan's scale, or null when it does not fit that scale. */
export function gradeValue(grade: string | null, scale: Scale): number | null {
  if (grade === null) return null;
  if (scale === "letter") return letters[grade] ?? null;
  const value = /^\d/.test(grade) ? Number(grade) : NaN;
  return value <= scales[scale].max ? value : null;
}
export function resultOf(course: Pick<Course, "status" | "grade">, plan: Pick<DegreePlan, "scale" | "passMark">): CourseStatus {
  if (course.status !== "passed" && course.status !== "failed") return course.status;
  const value = gradeValue(course.grade, plan.scale);
  return value === null ? course.status : value >= plan.passMark ? "passed" : "failed";
}
export const termOrder = (term: string | null) => { if (!term) return Number.MAX_SAFE_INTEGER; const [season, year] = term.split(" "); return Number(year) * 4 + seasons.indexOf(season as (typeof seasons)[number]); };
const keyOf = (course: Pick<Course, "code" | "name">) => course.code || course.name.toLowerCase();

type Group = { key: string; attempts: Course[]; best: Course; state: CourseStatus };
/** All attempts at one course together, oldest first. */
export function groupCourses(courses: Course[], plan: DegreePlan): Group[] {
  const groups = new Map<string, Course[]>();
  for (const course of [...courses].sort((a, b) => termOrder(a.term) - termOrder(b.term))) groups.set(keyOf(course), [...groups.get(keyOf(course)) ?? [], course]);
  return [...groups].map(([key, attempts]) => {
    for (const state of ["passed", "current", "planned", "failed", "withdrawn"] as const) { const found = attempts.findLast(course => resultOf(course, plan) === state); if (found) return { key, attempts, best: found, state }; }
    throw new Error("A course without a status");
  });
}

const sum = (items: Course[]) => Math.round(items.reduce((total, course) => total + course.credits, 0) * 10) / 10;
function weighted(items: Course[], scale: Scale): number | null {
  const graded = items.flatMap(course => { const value = gradeValue(course.grade, scale); return value === null || !course.credits ? [] : [{ value, credits: course.credits }]; });
  const credits = graded.reduce((total, item) => total + item.credits, 0);
  return credits ? graded.reduce((total, item) => total + item.value * item.credits, 0) / credits : null;
}

export function degreeProgress(courses: Course[], plan: DegreePlan) {
  const groups = groupCourses(courses, plan), of = (state: CourseStatus) => sum(groups.filter(group => group.state === state).map(group => group.best));
  const earned = of("passed"), current = of("current"), planned = of("planned"), required = plan.requiredCredits;
  const share = (credits: number) => Math.max(0, Math.min(100, credits / required * 100));
  const finished = (course: Course) => ["passed", "failed"].includes(resultOf(course, plan));
  const counted = groups.flatMap(group => {
    const done = group.attempts.filter(course => finished(course) && gradeValue(course.grade, plan.scale) !== null);
    if (plan.repeatRule === "all" || done.length < 2) return done;
    return plan.repeatRule === "last" ? done.slice(-1) : [done.reduce((best, course) => gradeValue(course.grade, plan.scale)! > gradeValue(best.grade, plan.scale)! ? course : best)];
  });
  const terms = [...new Set(courses.map(course => course.term))].sort((a, b) => termOrder(a) - termOrder(b)).map(term => {
    const items = courses.filter(course => course.term === term).sort((a, b) => a.code.localeCompare(b.code) || a.name.localeCompare(b.name));
    return { term, courses: items, credits: sum(items.filter(course => resultOf(course, plan) !== "withdrawn")), average: weighted(items.filter(finished), plan.scale) };
  });
  // The usual pace: credits passed in each ordinary (Fall or Spring) term that is over. A term with only failed courses counts as 0.
  const pace = terms.filter(item => item.term && /^(Fall|Spring)/.test(item.term) && !item.courses.some(course => ["current", "planned"].includes(resultOf(course, plan))) && item.courses.some(finished)).map(item => sum(item.courses.filter(course => resultOf(course, plan) === "passed")));
  const perTerm = pace.length >= 2 ? pace.reduce((a, b) => a + b, 0) / pace.length : null, left = Math.max(0, Math.round((required - earned) * 10) / 10), after = Math.max(0, left - current);
  return {
    earned, current, planned, required, left, unplanned: Math.max(0, Math.round((left - current - planned) * 10) / 10),
    // Rounded down, so 100% always means finished.
    percent: Math.floor(share(earned)), bars: { earned: share(earned), current: Math.min(share(current), 100 - share(earned)), planned: Math.max(0, Math.min(share(planned), 100 - share(earned + current))) },
    average: weighted(counted, plan.scale), graded: counted.length, terms, perTerm: perTerm === null ? null : Math.round(perTerm), termsLeft: perTerm ? Math.ceil(after / perTerm) : null,
    repeats: groups.filter(group => group.state === "failed" && group.best.kind === "required").map(group => group.best)
  };
}

export type Suggestion = { course: Course; covers: { title: string; priority: CareerTopic["priority"] }[]; waitsFor: string[]; opens: string[]; repeat: boolean };
const points = { critical: 3, important: 2, optional: 0 } as const;
const teachesTopic = (course: Course, topic: CareerTopic) => course.teaches.some(skill => coveringName(skill, topic.title) !== null);

/** The remaining courses that close gaps of the chosen career, the most useful first. */
export function recommendCourses(courses: Course[], plan: DegreePlan, topics: CareerTopic[]) {
  const groups = groupCourses(courses, plan), taken = groups.filter(group => group.state === "passed" || group.state === "current").map(group => group.best);
  const gaps = topics.filter(topic => topic.priority !== "optional" && (topic.evidence === "none" || topic.evidence === "learning"));
  const open = gaps.filter(topic => !taken.some(course => teachesTopic(course, topic)));
  const candidates = groups.filter(group => group.state === "planned" || group.state === "failed").map(group => ({ course: group.best, repeat: group.attempts.some(course => resultOf(course, plan) === "failed"), covers: open.filter(topic => teachesTopic(group.best, topic)) }));
  const done = new Set(taken.map(course => course.code).filter(Boolean)), own = (course: Course) => candidates.find(item => item.course === course)!.covers.reduce((total, topic) => total + points[topic.priority], 0);
  /** Every remaining course that cannot start before this one; safe when prerequisites form a circle. */
  const opens = (start: Course) => {
    const seen = new Set<Course>(), queue = [start];
    for (let course; (course = queue.shift());) for (const { course: other } of candidates) if (course.code && other !== start && !seen.has(other) && other.requires.includes(course.code)) { seen.add(other); queue.push(other); }
    return [...seen];
  };
  const suggestions = candidates.map(({ course, covers, repeat }) => {
    const next = opens(course).filter(other => own(other) > 0);
    // A prerequisite is worth half of what it makes possible, so the way to a useful course is not hidden.
    return { course, repeat, covers: covers.map(({ title, priority }) => ({ title, priority })).sort((a, b) => points[b.priority] - points[a.priority]), waitsFor: course.requires.filter(item => !done.has(item)), opens: next.map(other => other.code || other.name), worth: own(course) + next.reduce((total, other) => total + own(other), 0) / 2 };
  }).filter(item => item.worth > 0).sort((a, b) => Number(a.waitsFor.length > 0) - Number(b.waitsFor.length > 0) || b.worth - a.worth || Number(b.course.kind === "required") - Number(a.course.kind === "required") || a.course.name.localeCompare(b.course.name));
  const covered = (topic: CareerTopic) => candidates.some(item => item.covers.includes(topic));
  return { suggestions: suggestions.map(({ worth: _worth, ...item }): Suggestion => item), gaps: gaps.length, closedByCourses: gaps.length - open.length, uncovered: open.filter(topic => topic.priority === "critical" && !covered(topic)).map(({ title, href }) => ({ title, href })) };
}

export const showAverage = (value: number, scale: Scale) => `${value.toFixed(scales[scale].max === 4 ? 2 : 1)} / ${scales[scale].max === 4 ? "4.0" : scales[scale].max}`;
