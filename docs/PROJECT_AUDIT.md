# Project audit and backlog

28 December 2026. Written after reading the code, running the tests and opening every page. Update it when an item is done.

## In one paragraph

Every tool in the menu works with real data, and the access rules live in the database, not only in the pages.
The weakest areas: a few things the project report requires are still missing (first rows below), nobody outside the team has
tested the site, and styles have grown in too many files.

## Strengths to keep

- **Rules in the database.** Students can only read and change their own rows, and grading, badges and reviews cannot be written from the browser (`supabase/migrations`, `scripts/test-rls.mjs`).
- **AI is checked by code.** It drafts and explains. Code removes invented facts, and people decide (`src/lib/career-analysis/explain.ts`, `src/lib/application-agent/check.ts`).
- **Every score can be explained** and gives the same answer for the same profile (`src/lib/career-analysis/score.ts`).
- **Tests at four levels:** units, database rules, public pages in CI, and signed-in journeys.
- **One design** in dark and light, with keyboard, contrast and reduced-motion support (`docs/DESIGN_SYSTEM.md`).

## Done with this audit

| Priority | Problem | Fix |
|---|---|---|
| P0 | A pass on the new skill checks did not show on the profile portfolio | Migration `202612270008_portfolio_any_check.sql` |
| P0 | Known security problems in build tools (one critical) | Packages updated; `npm audit` reports none |
| P0 | Students outside the team could not finish signing up or reset a password: the live site had no mail service of its own | A Gmail account sends the emails since 28 December 2026 |
| P1 | The guide robot gave up on slow pages, and covered the last button on seven pages | It keeps looking, and pages have room at the bottom, `docs/GUIDE.md` |
| P2 | The Jobs page had one attempt at loading, and showed "temporarily unavailable" when the search was slow | A second attempt, `src/lib/retry.ts` |
| P1 | Email links only worked in the browser that asked for them, not on a phone | `/email-link`, `docs/ACCOUNT_RECOVERY.md` |
| P1 | New students saw a scattered sentence on Career analysis and CV analysis, because the notice for an empty profile was laid out as columns | One sentence again, and a signed-in test with an empty profile |
| P1 | A crashed page showed a bare browser message | `src/app/error.tsx`, `src/app/global-error.tsx` |
| P1 | Homepage icons were grey 3D pictures and typed characters | One icon family everywhere, `src/components/app-icons.tsx` |
| P1 | No privacy page, and students were not told that a reviewer may let the AI read a proof | `/privacy` and the note on the upload page, `docs/PRIVACY.md` |
| P1 | Students could not delete their account, and uploaded files would have stayed behind | `/account/delete`, `docs/DELETE_ACCOUNT.md` |
| P1 | Only React and SQL had a check, so the three proven skills of "Ready to apply" were out of reach | JavaScript, Python, HTML and CSS added, 20 questions each |
| P1 | About 1 in 20 project interviews refused to start: the database read the clock twice | Migration `202612280002_interview_start_clock.sql` |
| P1 | Students could not take a copy of their data | `/account/data`, `docs/DOWNLOAD_DATA.md` |
| P1 | Signed-in tests could be skipped before a release | `npm run test:live:all` runs all of them |

## Backlog

P0 is critical, P1 high, P2 medium, P3 optional. No P0 item is open.

| | Improvement | Why it matters | How |
|---|---|---|---|
| P1 | Admin can manage jobs, skills and careers, see statistics, and read one log of all admin actions | Required by the report (FR-A.1 to FR-A.5); today admins review proof, checks, interviews and workshops | Admin pages with database functions that check the role and write the log |
| P1 | How often a skill appears in current listings of a career | Required (FR-4.3), and it tells students what to learn first | Count over the real listings, shown in Career analysis with the number of jobs behind it |
| P1 | Learning plan by month | Required (FR-5.1); roadmaps have an order but no dates | Spread the open topics over months from the student's weekly hours |
| P1 | Earlier versions of the main CV | Required (FR-6.6); only the text sent with an application is kept | Save a version when the CV changes; open and restore it |
| P1 | Phone app | Required (sections 3.1 and 17) | First a token sign-in for the API, then an Expo app in small stages |
| P1 | Test with five to eight real students | Everything so far was tested by its makers | The kit is ready, see `docs/STUDENT_TESTING.md`; the owner finds the students |
| P2 | Styles in 19 global files (350 KB of source) | Later files override earlier ones, so small changes can surprise | Move each page's styles into its own module, page by page, and delete what is unused |
| P2 | `PortfolioBuilder.jsx` is 1,131 lines without types | The largest hand-written component and the only one the type checker cannot see | Split it by step and convert it to TypeScript |
| P2 | Safari and iPhone | Only tested in Chromium browsers | Add WebKit to the CI browser suite, then try a real phone |
| P2 | Backups | Not confirmed that the live database has automatic backups | Check the plan; otherwise a scheduled export to private storage |
| P3 | Add a job from outside to Applications | Insights only see jobs found inside CareerForge | A short form: title, company, link |
| P3 | Real questions from Greenhouse job forms | The agent could prepare answers to the actual form | Read the public form; the student still sends it |
| P3 | Arabic interface | Useful for the audience in Lebanon | Text files per language and right-to-left layout; large |

## Suggested order

1. Tests with students, then fix what they stumble on.
2. The missing parts of the report, then the phone app. Corrections to the report itself are in `docs/REPORT_CHANGES.md`.
3. Technical clean-up: the portfolio builder and the styles.

## Libraries

No new interface library is recommended. shadcn/ui, Radix, Tailwind and Motion are already here and cover the need; Aceternity, Magic UI, React Bits
and GSAP would add weight and a second visual style. The icons are Phosphor (MIT), copied as shapes so only the ones in use are shipped.
