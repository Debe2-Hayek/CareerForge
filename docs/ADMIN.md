# Admin pages

For people with the admin role. Report: FR-A.1, FR-A.3, FR-A.4, FR-A.5. Managing skills and careers (FR-A.2) is the next step.

| Page | What an admin does there |
|---|---|
| `/admin/jobs` | Add a real opening or a practice job, edit it, hide it, delete it. Hide an imported job that is wrong or unsafe. |
| `/admin/sources` | Switch an import off, and choose how applications work for each source. |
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

## How applications work for a source (report 16.2)

1. **CareerForge sends it**, after the student approves it and presses Send. Practice jobs only.
2. **CareerForge prepares it**, and the student sends it on the employer's page.
3. **Employer's page only:** the Application agent does not write for these jobs.

## Where the code is

- Database: `supabase/migrations/202612310001_admin_pages.sql`
- Rules and words: `src/lib/admin/`; pages: `src/app/admin/`, `src/components/admin/`; API: `src/app/api/v1/admin/`
- Tests: `src/lib/admin/admin.test.ts`, `scripts/verify-admin-pages-live.mjs`

## Questions an instructor may ask

**Why check the role in the database if the API already does?** The browser holds a key that can call the database. If only our API checked, a student could skip it.

**How is a new job matched at once?** Matching runs when a student opens the list. The meaning of the text, used for search, is calculated when the job is saved.

**How do you know the log is complete?** Decisions on proof, interviews, checks and workshops are written by database triggers, in the same transaction as the decision. If the log line fails, the change fails too.

**Can an admin cheat?** An admin cannot review their own proof, and every decision has their name and time. Someone with the database password could still change the log; that password is not in the app.

**Why does a rejection not appear among the steps from saved to offer?** A rejected application was still an application, so it is counted beside the steps.
