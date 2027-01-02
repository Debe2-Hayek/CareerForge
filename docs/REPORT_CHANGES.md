# Corrections for the project report

The report (`helper/CareerForge_Software_Engineering_Report`) was written before most of the product. These passages no longer
match it. Replace the text on the left with the text on the right. Section numbers are the report's.

## 1. Database access: Supabase client and SQL migrations instead of Prisma

| Section | In the report | Replace with |
|---|---|---|
| Cover | Next.js, TypeScript, React Native, Supabase, Prisma, LLM API | Next.js, TypeScript, React Native, Supabase, LLM API |
| 1 | "a PostgreSQL database accessed through Prisma ORM" | "a PostgreSQL database accessed through the Supabase client under Row Level Security" |
| 6, Maintainability | "Single Prisma schema as the source of truth for the data model" | "Versioned SQL migrations are the single source of truth for the data model, including its access rules" |
| 7.1 | "Prisma as the single ORM boundary. One schema file is the source of truth…" | "SQL migrations as the single source of truth. Tables, constraints, access rules and functions are defined together in reviewed SQL files. The server reads and writes with the signed-in user's own rights, and checks incoming data with Zod." |
| 7.1 | "Prisma connects to Supabase's Postgres connection string for typed queries/migrations, while Row Level Security…" | "The website holds no database password. Every request runs as the signed-in user, and Row Level Security…" |
| 7, figure | Box "Prisma ORM" | "Supabase client (user's session, RLS)" |
| 8, table | The row about Prisma | "Supabase client and SQL migrations: requests carry the user's rights, so the database itself enforces ownership. A checksum-tracked runner applies the migrations." |
| 8.1 | "a real relational database or type-safe access via Prisma" | "a real relational database" |
| 9 | "In Prisma, this is one schema file; it is shown…" | "The schema is defined in SQL migrations; it is shown…" |
| 11.1, figure | "INSERT cv + analysis (Prisma)" | "INSERT cv + analysis" |
| 14.2, table | Direct connection "Used by Prisma for migrations" | "Used by the migration runner and database tests" |
| 18.2 | "Prisma migrations run as an explicit, reviewed pipeline step" | "SQL migrations run as an explicit, reviewed step" |
| 19, phase 1 | "Prisma schema initialized" | "first SQL migration" |
| 20, steps 2, 3 and 9 | Installing Prisma, `schema.prisma`, `npx prisma migrate dev` | "Write the schema as SQL files in `supabase/migrations` and apply them with `npm run db:migrate`." |

**Why this is a better choice, if asked:** Prisma connects with a database password, and such a connection normally skips Row Level Security, so every
query would have to repeat the ownership check. With the user's own session, a forgotten check in the code cannot show another
student's data.

## 2. Sending applications: the student approves each one

| Section | In the report | Replace with |
|---|---|---|
| 3.1 | "submitting applications through permitted integrations when the user has enabled automatic submission" | "submitting applications through permitted integrations after the student has approved that application" |
| 5.7, FR-7.5 | "System submits the application automatically only on platforms with a supported API…" | "The system sends an application only to a platform with a supported integration, only while the student allows sending, and only after the student has approved that application. Elsewhere it prepares the text and the student applies on the employer's site." |
| 5.7, FR-7.10 | "auto-submit is opt-in, never a silent default" | "sending is off until the student turns it on, and can be turned off at any time" |
| 6, Consent | "Every automatic submission must be associated with a recorded user consent state" | "Every submission is tied to a recorded consent, checked again at the moment of sending" |
| 16.2, tier 1 | "The Agent submits directly, but only when the user has opted in to auto-submit" | "The Agent submits after the student's approval of that application" |

**Why, if asked:** an application speaks in the student's name. A wrong one cannot be taken back, so a person decides each time.
The agent still does the work: it checks the job, writes, verifies every sentence and fills the form.

## 3. Things the product does beyond the report

| Section | In the report | Now |
|---|---|---|
| 3.3, 3.4, 16.1, 21 | Real job listings are a future enhancement | Real listings from permitted public sources are included, beside the practice employer (`LIVE_JOBS.md`) |
| 3.3, 5.8 | Graduation simulator is a stretch goal | Built (`GRADUATION_SIMULATOR.md`) |
| 3.3, 5.9 | AI assistant is a stretch goal | Built, answers with sources (`ASSISTANT.md`). It also explains every page and does small tasks after the student confirms, with Undo (`GUIDE.md`) |
| 5.6, FR-6.6 | Versioned copies of the CV | Also says in plain words what changed, can restore and undo, and shows which CV was current for each application (`CV_VERSIONS.md`) |
| FR-4.1 | Jobs are collected from several sources | The same, but only computer science jobs, in nine fields. The list starts with Lebanon, the region and remote jobs open to Lebanon (`LIVE_JOBS.md`) |
| FR-A.2 | Admins manage experience levels | Admins manage careers, skills and free courses, and open jobs suggest a career's skills. The five experience levels are fixed, because matching depends on their order (`ADMIN.md`) |
| M7 | The agent prepares CV text and a letter | It fits the whole CV line by line, shows every change, and lists what the job asks for with the student's evidence (`APPLICATION_AGENT.md`) |
| M7 | The CV is tailored to the job | It also leaves out skills the job does not ask for (the student can put them back), follows the order used for modern CVs, and says plainly when a job does not fit (`APPLICATION_AGENT.md`) |
| M7 | Separate pages for the tracker, the agent and the insights | One area, Applications: My jobs, a page for each job with four steps, and My results (`APPLICATIONS.md`) |
| M4, FR-4.1 | Jobs come only from the sources CareerForge imports | A student can also add a job found anywhere, from text, a screenshot or a link. It is private to them (`ADD_A_JOB.md`) |
| M7 | Application insights count statuses | The student also says how they applied, and My results compares the ways with an exact test. My jobs shows the week in one sentence (`APPLICATIONS.md`) |
| New | Not mentioned | Skill checks, reviewed proof with trust badges, project interviews, workshops with certificates, account export and deletion |

## 4. Not yet as the report says

Do not change these passages: they are planned work. The list is kept in `PROJECT_AUDIT.md`.

- Phone app (17). The token sign-in it needs (13) is built, see `TOKEN_SIGN_IN.md`.
