import { degreeProgress, groupCourses, seasons, termOrder, type Course, type DegreePlan } from "./model";

/*
 * Graduation simulator (report M8, FR-8.1): places the remaining courses into terms and shows what one slip does to the end.
 * Plain rules, no AI. A course waits for its prerequisites, runs only in the terms it is offered, and shares the term with
 * others up to the student's own credit limit. Terms are numbers (year * 4 + season), so they can be compared.
 */
export type WhatIf = "fail" | "later";
export type Step = { course: Course; failed: boolean };
export type PathTerm = { term: number; steps: Step[]; open: number; credits: number };
export type Path = { terms: PathTerm[]; end: number };
type Node = { course: Course; needs: Node[]; opens: Node[]; now: number | null; wanted: number | null; height: number };

export const termName = (term: number) => `${seasons[term % 4]} ${Math.floor(term / 4)}`;
/** The term a day falls in: January to May, June to August, September to December. */
export const termAt = (day: Date) => day.getUTCFullYear() * 4 + (day.getUTCMonth() < 5 ? 1 : day.getUTCMonth() < 8 ? 2 : 3);
const ordinary = (term: number) => term % 4 === 1 || term % 4 === 3;
const round = (n: number) => Math.round(n * 10) / 10;

export function prepare(courses: Course[], plan: DegreePlan, now: number) {
  const groups = groupCourses(courses, plan), byCode = new Map(groups.filter(group => group.best.code).map(group => [group.best.code, group]));
  // Left to do: planned, current, and required courses that were failed or dropped. Then whatever those still need.
  const left = new Set(groups.filter(group => ["planned", "current"].includes(group.state) || (group.state !== "passed" && group.best.kind === "required")));
  const missing = new Map<string, Course[]>();
  for (const group of left) for (const code of group.best.requires) {
    const needed = byCode.get(code);
    if (!needed) missing.set(code, [...missing.get(code) ?? [], group.best]); else if (needed.state !== "passed") left.add(needed);
  }
  const nodes = new Map([...left].map(group => [group, { course: group.best, needs: [], opens: [], now: null, wanted: null, height: 0 } as Node]));
  const started: Course[] = [];
  for (const [group, node] of nodes) {
    node.needs = node.course.requires.flatMap(code => { const needed = byCode.get(code); return needed && nodes.has(needed) ? [nodes.get(needed)!] : []; });
    for (const needed of node.needs) needed.opens.push(node);
    const term = node.course.term ? termOrder(node.course.term) : null;
    if (group.state === "current") node.now = Math.max(now, term ?? now);
    // Planned for the term that is running: it has probably started, so it counts as taken now.
    else if (group.state === "planned" && term === now && !node.needs.length) { node.now = now; started.push(node.course); }
    else if (group.state === "planned") node.wanted = term;
  }
  const all = [...nodes.values()];
  // Take away courses with nothing left to wait for, again and again. What remains is in, or behind, a circle.
  const order: Node[] = [], waiting = new Set(all);
  for (let found = true; found;) { found = false; for (const node of waiting) if (node.now !== null || node.needs.every(item => !waiting.has(item))) { waiting.delete(node); order.push(node); found = true; } }
  for (const node of order.reverse()) node.height = 1 + Math.max(0, ...node.opens.map(item => item.height));
  const circle: Node[] = [];
  if (waiting.size) { let node = [...waiting][0]; while (!circle.includes(node)) { circle.push(node); node = node.needs.find(item => waiting.has(item))!; } circle.splice(0, circle.indexOf(node)); }
  const progress = degreeProgress(courses, plan);
  return {
    plan, now, nodes: all, started, perTerm: progress.perTerm,
    open: Math.max(0, round(progress.left - all.reduce((total, node) => total + node.course.credits, 0))),
    circle: circle.map(node => node.course), missing: [...missing].map(([code, by]) => ({ code, by })),
    // Only in Summer, while Summer is off: no term would ever fit.
    noTerm: plan.summerCredits > 0 ? [] : all.filter(node => node.now === null && node.course.offered.length === 1 && node.course.offered[0] === "Summer").map(node => node.course)
  };
}
export type Prepared = ReturnType<typeof prepare>;

function runs(node: Node, term: number, plan: DegreePlan) {
  const { offered } = node.course;
  if (offered.length && !(offered as string[]).includes(seasons[term % 4])) return false;
  // A short term is used when Summer is on, or when the student planned this course there.
  return ordinary(term) || (term % 4 === 2 && plan.summerCredits > 0) || node.wanted === term;
}
const limitOf = (term: number, plan: DegreePlan) => ordinary(term) ? plan.termCredits : term % 4 === 2 && plan.summerCredits > 0 ? plan.summerCredits : Infinity;

type Sort = (a: Node, b: Node) => number;
const wide = (node: Node) => node.course.offered.length || 3, wish = (node: Node) => node.wanted ?? Infinity;
const compare = (a: number, b: number) => a === b ? 0 : a < b ? -1 : 1;
/** Filling terms perfectly is a hard problem, so several sensible orders are tried and the earliest finish wins. */
const orders: Sort[] = [
  (a, b) => b.height - a.height || wide(a) - wide(b) || compare(wish(a), wish(b)) || b.course.credits - a.course.credits,
  (a, b) => b.height - a.height || b.course.credits - a.course.credits,
  (a, b) => wide(a) - wide(b) || b.height - a.height || b.course.credits - a.course.credits,
  (a, b) => b.height + 3 / wide(b) - a.height - 3 / wide(a) || b.course.credits - a.course.credits,
  (a, b) => b.course.credits - a.course.credits || b.height - a.height,
  (a, b) => compare(wish(a), wish(b)) || b.height - a.height
];

const passTerms = (path: Path) => new Map(path.terms.flatMap(item => item.steps.filter(step => !step.failed).map(step => [step.course, item.term] as const)));

function place(ready: Prepared, sort: Sort, changes: Map<Course, WhatIf>, usual: Map<Course, number>): Path {
  const { plan, now } = ready, terms = new Map<number, PathTerm>(), passed = new Map<Node, number>(), from = new Map<Node, number>(), failed = new Set<Node>();
  const at = (term: number) => { let item = terms.get(term); if (!item) terms.set(term, item = { term, steps: [], open: 0, credits: 0 }); return item; };
  const take = (node: Node, term: number) => {
    const fails = changes.get(node.course) === "fail" && !failed.has(node), item = at(term);
    item.steps.push({ course: node.course, failed: fails }); item.credits = round(item.credits + node.course.credits);
    if (fails) { failed.add(node); from.set(node, term + 1); } else passed.set(node, term);
  };
  for (const node of ready.nodes) {
    if (node.now !== null) { if (changes.get(node.course) === "later") from.set(node, node.now + 1); else take(node, node.now); }
    else from.set(node, Math.max(now + 1, node.wanted ?? 0, changes.get(node.course) === "later" ? (usual.get(node.course) ?? now) + 1 : 0));
  }
  const queue = [...ready.nodes].sort(sort);
  let open = ready.open;
  for (let term = now + 1; (passed.size < ready.nodes.length || open > 0) && term < now + 4000; term++) {
    const limit = limitOf(term, plan);
    for (const node of queue) {
      if (passed.has(node) || from.get(node)! > term || !runs(node, term, plan) || !node.needs.every(item => passed.has(item) && passed.get(item)! < term)) continue;
      const used = terms.get(term)?.credits ?? 0;
      // A course bigger than the limit still gets a term of its own.
      if (used === 0 || round(used + node.course.credits) <= limit) take(node, term);
    }
    // Credits the student has not chosen courses for yet fill what is left of the term.
    const free = Number.isFinite(limit) ? Math.min(open, Math.max(0, round(limit - (terms.get(term)?.credits ?? 0)))) : 0;
    if (free > 0) { const item = at(term); item.open = free; item.credits = round(item.credits + free); open = round(open - free); }
  }
  const list = [...terms.values()].sort((a, b) => a.term - b.term);
  return { terms: list, end: list.at(-1)?.term ?? now };
}

function best(ready: Prepared, changes = new Map<Course, WhatIf>(), usual = new Map<Course, number>()): Path {
  const moved = (path: Path) => [...passTerms(path)].filter(([course, term]) => usual.get(course) !== term).length;
  return orders.map(sort => place(ready, sort, changes, usual)).reduce((a, b) => b.end < a.end || (b.end === a.end && usual.size > 0 && moved(b) < moved(a)) ? b : a);
}

/** The same path without its failed attempts. Current courses stay where they are. */
function withoutSlips(path: Path, ready: Prepared): Path {
  const current = new Map(ready.nodes.flatMap(node => node.now === null ? [] : [[node.course, node.now] as const])), terms = new Map<number, PathTerm>();
  const at = (term: number) => { let item = terms.get(term); if (!item) terms.set(term, item = { term, steps: [], open: 0, credits: 0 }); return item; };
  for (const [course, term] of passTerms(path)) { const item = at(current.get(course) ?? term); item.steps.push({ course, failed: false }); item.credits = round(item.credits + course.credits); }
  for (const item of path.terms) if (item.open) { const to = at(item.term); to.open = item.open; to.credits = round(to.credits + item.open); }
  const list = [...terms.values()].sort((a, b) => a.term - b.term);
  return { terms: list, end: list.at(-1)?.term ?? ready.now };
}

/** The expected path, and for each remaining course where graduation lands if only that course slips. */
export function expectedPath(ready: Prepared) {
  let path = best(ready);
  for (let tries = 0; ; tries++) {
    const usual = passTerms(path), slips = new Map<Course, Record<WhatIf, number>>();
    let better: Path | null = null;
    for (const { course } of ready.nodes) {
      const ends = (["fail", "later"] as const).map(kind => { const other = best(ready, new Map([[course, kind]]), usual); if (other.end < (better ?? path).end) better = other; return other.end; });
      slips.set(course, { fail: Math.max(path.end, ends[0]), later: Math.max(path.end, ends[1]) });
    }
    // A slip can never help. If it seemed to, a better order exists, so that one becomes the expected path.
    if (!better || tries === 5) return { path, usual, slips };
    path = withoutSlips(better, ready);
  }
}
export type Expected = ReturnType<typeof expectedPath>;

const between = (a: number, b: number, plan: DegreePlan) => { let n = 0; for (let term = a + 1; term <= b; term++) if (ordinary(term) || (term % 4 === 2 && plan.summerCredits > 0)) n++; return n; };

/** What the chosen slips do together, and why. */
export function simulate(ready: Prepared, expected: Expected, changes: Map<Course, WhatIf>) {
  const found = best(ready, changes, expected.usual), path = { ...found, end: Math.max(found.end, expected.path.end) };
  const after = passTerms(path), before = expected.usual, late = (node: Node) => (after.get(node.course) ?? 0) > (before.get(node.course) ?? 0);
  // The longest line of moved courses that starts at a changed one: this is what carries the delay.
  const line = (node: Node): Node[] => [node, ...node.opens.filter(late).map(line).reduce((a, b) => b.length > a.length ? b : a, [])];
  const chain = ready.nodes.filter(node => changes.has(node.course)).map(line).reduce((a, b) => b.length > a.length ? b : a, []);
  const delay = between(expected.path.end, path.end, ready.plan), last = chain.at(-1);
  return {
    path, delay: path.end > expected.path.end ? Math.max(1, delay) : 0,
    chain: chain.map(node => ({ course: node.course, before: before.get(node.course)!, after: after.get(node.course)! })),
    /** Courses of the chain that had to wait a term because they do not run every term. */
    seasonal: chain.filter(node => { const { offered } = node.course, to = after.get(node.course)!; return offered.length > 0 && late(node) && between(before.get(node.course)!, to, ready.plan) > 1; }).map(node => node.course),
    /** The delay reaches the end through full terms, not through prerequisites. */
    full: path.end > expected.path.end && !!last && after.get(last.course) !== path.end
  };
}
export type Simulation = ReturnType<typeof simulate>;

/** Courses the student planned for a term they cannot be in, with the reason. */
export function movedWishes(ready: Prepared, expected: Expected) {
  return ready.nodes.flatMap(node => {
    const to = expected.usual.get(node.course), wanted = node.wanted;
    if (wanted === null || to === undefined || to === wanted) return [];
    const first = node.needs.find(item => (expected.usual.get(item.course) ?? 0) >= wanted);
    const reason = wanted <= ready.now ? "that term has passed" : !runs({ ...node }, wanted, ready.plan) ? `it is only offered in ${node.course.offered.join(" and ")}` : first ? `it needs ${first.course.code || first.course.name} first` : "that term is full";
    return [{ course: node.course, wanted, to, reason }];
  });
}
