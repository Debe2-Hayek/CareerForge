# Project audit and backlog

28 December 2026. Written after reading the code, running the tests and opening every page. Update it when an item is done.

## In one paragraph

CareerForge is complete: every tool in the menu works with real data, and the access rules live in the database, not only in the pages.
The weakest areas are now around the product, not inside it: nobody outside the team has tested the site, and styles have grown in
too many files.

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
| P2 | Confirmation email in its new design | The new password reset email was used on the live site, at another address than the sender. The new confirmation email uses the same way of sending, but nobody has received it yet | One real sign-up, for example before the student test |
| P1 | Test with five to eight real students | Everything so far was tested by its makers | The kit is ready, see `docs/STUDENT_TESTING.md`; the owner finds the students |
| P2 | Stricter script policy in the browser | The current policy blocks framing and plugins but does not limit scripts | Allow only our own scripts, first in report-only mode |
| P2 | Styles in 19 global files (350 KB of source) | Later files override earlier ones, so small changes can surprise | Move each page's styles into its own module, page by page, and delete what is unused |
| P2 | Prisma is used only for one health check | It adds packages and a build step for a single `SELECT 1` | Replace it with the Supabase client and remove Prisma |
| P2 | `PortfolioBuilder.jsx` is 1,131 lines without types | The largest hand-written component and the only one the type checker cannot see | Split it by step and convert it to TypeScript |
| P2 | Safari and iPhone | Only tested in Chromium browsers | Add WebKit to the CI browser suite, then try a real phone |
| P2 | Backups | Not confirmed that the live database has automatic backups | Check the plan; otherwise a scheduled export to private storage |
| P3 | Add a job from outside to Applications | Insights only see jobs found inside CareerForge | A short form: title, company, link |
| P3 | Real questions from Greenhouse job forms | The agent could prepare answers to the actual form | Read the public form; the student still sends it |
| P3 | Arabic interface | Useful for the audience in Lebanon | Text files per language and right-to-left layout; large |

## Suggested order

1. Tests with students, then fix what they stumble on. Before that, one real sign-up.
2. Technical clean-up: script policy, Prisma, the portfolio builder and the styles.

## Libraries

No new interface library is recommended. shadcn/ui, Radix, Tailwind and Motion are already here and cover the need; Aceternity, Magic UI, React Bits
and GSAP would add weight and a second visual style. The icons are Phosphor (MIT), copied as shapes so only the ones in use are shipped.
