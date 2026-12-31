# Admin pages

For people with the admin role. Report: FR-A.1 to FR-A.5.

| Page | What an admin does there |
|---|---|
| `/admin/jobs` | Add a real opening or a practice job, edit it, hide it, delete it. Hide an imported job that is wrong or unsafe. |
| `/admin/sources` | Switch an import off, and choose how applications work for each source. |
| `/admin/careers` | Add a career, change how important a topic is, add skills to a career, or hide it. |
| `/admin/careers/skills` | Add a skill the job import misses, and other ways people write a skill. |
| `/admin/careers/courses` | Add a free course, or hide one that no longer works. |
| `/admin/statistics` | See counts: students, open jobs, applications, interviews, offers, rejections, and which parts are used. |
| `/admin/log` | Read what admins changed or decided, and when. |

## Rules

- **The role is checked twice:** by the API, and again inside the database function that does the work. A student who calls the database directly is refused too. The pages answer "not found" to anyone else.
- **A job that students use is never deleted.** If somebody saved it or prepared an application, the admin can only hide it. The student keeps it, marked as closed.
- **An imported job cannot be edited,** because the next import would undo the change. A hidden one stays hidden after every import.
- **A real opening has a last day** and closes by itself. It needs an `https` link to the employer.
- **Only practice jobs can receive an application from CareerForge.** The database refuses this choice for every other source.
- **Statistics are counts only.** The database never returns who. Admin accounts are left out.
- **The log cannot be changed through the site,** not even by an admin. It holds no student names. When an admin deletes their account, the lines stay without the name.

## Careers, skills and courses

- **The built-in lists stay in the code,** where they are tested. The database holds only what an admin added or changed, laid over them. "Put back to standard" removes the change.
- **A new career needs** a name, its job titles, and at least three skills. "Look in the jobs" counts what open jobs with those titles ask for: half or more is Critical, a quarter or more is Important. Below ten jobs nothing is called Critical, because the numbers say too little. The admin decides.
- **Students see it at once** in Career analysis, the Academic planner, the assistant and "What jobs ask for". It has no roadmap, so the pages offer its jobs, and a "Learn" link only where CareerForge teaches that skill.
- **A new skill** is marked on open jobs that mention it, and later imports find it. "Look in the jobs first" shows if a word is too common. A spelling can mean only one skill.
- **Experience levels are fixed** (internship, entry, mid, senior, lead). Matching depends on their order, and every imported job is sorted into them, so changing them by hand would break the match.

## How applications work for a source (report 16.2)

1. **CareerForge sends it**, after the student approves it and presses Send. Practice jobs only.
2. **CareerForge prepares it**, and the student sends it on the employer's page.
3. **Employer's page only:** the Application agent does not write for these jobs.

## Where the code is

- Database: `supabase/migrations/202612310001_admin_pages.sql` and `202612310002_admin_taxonomy.sql`
- Rules and words: `src/lib/admin/`, `src/lib/taxonomy/`; pages: `src/app/admin/`, `src/components/admin/`; API: `src/app/api/v1/admin/`
- Tests: `src/lib/admin/admin.test.ts`, `src/lib/taxonomy/taxonomy.test.ts`, `scripts/verify-admin-pages-live.mjs`, `scripts/verify-admin-taxonomy-live.mjs`

## Questions an instructor may ask

**Why check the role in the database if the API already does?** The browser holds a key that can call the database. If only our API checked, a student could skip it.

**How is a new job matched at once?** Matching runs when a student opens the list. The meaning of the text, used for search, is calculated when the job is saved.

**Why not keep all careers in the database?** A roadmap has lessons, links and projects that belong together and are checked by tests. An admin changes what depends on the job market: importance, extra skills and new careers.

**How do you know the log is complete?** Decisions on proof, interviews, checks and workshops are written by database triggers, in the same transaction as the decision. If the log line fails, the change fails too.

**Can an admin cheat?** An admin cannot review their own proof, and every decision has their name and time. Someone with the database password could still change the log; that password is not in the app.

**Why does a rejection not appear among the steps from saved to offer?** A rejected application was still an application, so it is counted beside the steps.
