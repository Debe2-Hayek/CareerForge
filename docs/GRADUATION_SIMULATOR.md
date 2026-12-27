# Graduation simulator

`/graduation-simulator` shows the term a student is expected to finish in, and how failing or delaying a course changes it
(report M8, FR-8.1, a stretch goal). It uses the courses of the [Academic planner](ACADEMIC_PLANNER.md). Plain code, no AI.

## Rules
All of them are in `src/lib/academic/simulate.ts` and tested in `simulate.test.ts`.

- **What is left:** planned and current courses, required courses that were failed or dropped, and whatever those need first.
- **A course can be placed** when its prerequisites were passed in an earlier term, it is offered that season, the term is
  not before the one the student planned it for, and it fits the credit limit. A course bigger than the limit gets its own term.
- **Terms:** Fall and Spring. Summer only when turned on, or for a course the student planned there. Winter only for a planned course.
- **Credits without a course yet** fill the free places, so the date is not too early.
- **I fail it:** the course uses its place that term, earns nothing and comes back at the next possible term.
- **I take it later:** the course cannot be in its expected term. A course being taken now is dropped.
- **No room:** the student graduates later if this one course is taken later. Each course is simulated alone to find this.
- **Problems are named:** circles, prerequisites missing from the plan (treated as passed), and Summer-only courses while Summer is off.

## How the date is found
Courses and prerequisites form a directed graph. Terms are filled one after another, longest chain first. Filling terms perfectly
is a known hard problem (it contains bin packing), so six orders are tried and the earliest finish wins. On 1,500 random plans of
5 to 10 courses this gave the same date as trying every possibility, each time. A test repeats this on 200 plans. For large plans the
date is a very good answer, but not proven to be the earliest.

## Data
Migration `202612270006_graduation_simulator.sql` adds `plan_courses.offered`, `degree_plans.term_credits` (15 at first) and
`degree_plans.summer_credits` (0 means no Summer). The same owner-only rules apply. What-if choices are never sent or saved: the
simulation runs in the browser.

## Instructor questions
1. *Why a graph?* A failed course delays only what depends on it. Following the arrows gives exactly those courses.
2. *How do you detect a circle?* Courses with nothing left to wait for are removed again and again (Kahn's algorithm). If some stay,
   they are in a circle or behind one, and the page names the circle.
3. *Can a slip ever bring graduation forward?* No. If a slip seemed to help, a better order exists, so that order becomes the
   expected path. A test checks 300 random plans.
4. *Why not use AI?* A date needs the same answer every time, with a reason that can be checked by hand.
5. *Is the date certain?* No. It assumes every other course is passed and that courses run when the student says. The page says it is an estimate.

## Checks
`npm test`, `npm run test:rls` (development) and `scripts/verify-simulator-live.mjs` (development, temporary student).
