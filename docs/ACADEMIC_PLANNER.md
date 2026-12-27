# Academic planner

`/academic-planner` holds a student's own courses, shows how far they are from the degree, and says which remaining course
closes the most gaps for their target career (report FR-3.1 to FR-3.3). Plain code, no AI. Only the owner can see it.

## Rules
All of them are in `src/lib/academic/model.ts` and tested in `academic.test.ts`.

- **Credits** count once per course, when any attempt was passed. Failed, withdrawn, current and planned ones are shown apart.
- **Pass or fail** comes from the grade and the pass mark. Without a grade (a transfer credit) the student's own word is used.
- **Percent** is rounded down, so 100% always means finished. A degree must need more than 0 credits.
- **Average** is weighted by credits. For repeated courses the student picks their university's rule: last, best or every grade.
- **Pace** ("about 4 more terms") uses finished Fall and Spring terms, needs two of them, and counts a failed term as 0.
- **Take these first:** the gaps come from Career analysis (`analyseCareers`), so both pages agree. A course scores 3 for each
  Critical and 2 for each Important gap it closes, plus half of what it opens as a prerequisite. Courses that must wait come last.
  Topics already covered by a passed or current course no longer count as gaps here.
- **What a course teaches** is suggested from its name by hand-written rules (`course-skills.ts`), and the student can change it.
  A test checks that every suggestion matches a topic of a real career roadmap.
- **Pasted lists** are read by rules (`paste.ts`) and shown before saving. A line that is unclear is shown, not guessed.

## Data
Migration `202612270005_academic_planner.sql`: `degree_plans` (one per student) and `plan_courses` (up to 200). Row security
allows only the owner, the database checks every value, and each change gets a new revision so two tabs cannot overwrite each other.

| Address | Does |
|---|---|
| `GET`, `POST /api/v1/courses` | List; add 1 to 100 courses |
| `PATCH`, `DELETE /api/v1/courses/[id]` | Change or remove one course |
| `GET`, `PUT /api/v1/courses/plan` | Progress and recommended courses; save the degree settings |

The plan lists `degree_programs`, `courses` and `course_skills` as shared tables. They would need a real university catalogue,
which we do not have, and inventing one would be false data. So each student enters their own courses, with the skills on them.

## Instructor questions
1. *How do you know the recommended courses come from the career gaps?* `recommendCourses` receives the topics of Career analysis
   and keeps only Critical and Important ones without evidence. A course that matches none is never recommended; a test proves it.
2. *What happens when a course is repeated?* Attempts with the same code form one group. Credits count once; the average follows
   the chosen rule.
3. *What if two courses require each other?* The search remembers what it visited, so it ends. A test covers it.
4. *Why not use AI?* Credits and grades have one right answer. Rules are free, instant and can be checked by hand.
5. *Does passing a course prove the skill?* No. It closes the gap in this plan only. The profile and the "Verified" badge do not change.
6. *Is this an official record?* No, and the page says so. The university's catalogue and adviser decide.

## Checks
`npm test`, `npm run test:rls` (development) and `scripts/verify-planner-live.mjs` (development, temporary student).
