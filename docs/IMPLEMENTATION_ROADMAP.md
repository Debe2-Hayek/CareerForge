# CareerForge implementation roadmap

Owner-facing summary of every feature, with status and reminders: [OWNER_REVIEW_LOG.md](OWNER_REVIEW_LOG.md).

## Slim sidebar, career constellation, homepage capability ring - live, 25 November 2026 (PR #36)

The desktop sidebar is narrower with tighter rows, and Planned/Stretch tools fold into one "Coming soon" row
(`src/components/app-shell.tsx`). Signed-in Overview opens with "Your career constellation"
(`src/lib/constellation.ts`, unit-tested; `src/components/career-constellation.tsx`) built from the claims
overview. The homepage tile grid became a 3D ring, replaced on 26 Nov by a 2D feature slider and on 27 Dec by the typed strip (`src/components/screen-search.tsx`)
(examples in `feature-demos.tsx`). Reduced motion and the motion switch respected. No database change.

## Design pass: guided Overview, immersive assistant, homepage showcase - verified on development, 24 November 2026

The Overview opens on "Your path" (`src/lib/journey.ts`: four steps derived from profile strength, proof,
learning paths and the tracker, plus one next action; unit-tested), the career assistant is an immersive chat
(`src/components/career-assistant.tsx`), and the homepage gains "The Forge" (`src/components/forge-showcase.tsx`,
CSS-only, reduced-motion still frame). Navigation and existing animations unchanged. No database change.

## M6/M2: related-skill matching (Hugging Face assisted) - verified on development, 24 November 2026

CV-to-job and career analysis credit skills through a reviewed relations list (`src/data/skill-relations.ts`):
skills that show another count fully, close alternatives earn half, common spellings are normalised and job-title
words match by meaning. The list was proposed by the Hugging Face model all-MiniLM-L6-v2 offline and reviewed by a
person; the app applies it with plain code. No database change. Details: [CV_ANALYSIS.md](CV_ANALYSIS.md).

## R1 part 6: free text check (OCR) - verified on development, 24 November 2026

Admins can have a proof file's text read on CareerForge's server (PDF text layer or Tesseract OCR in
English, French and Arabic, no AI, no credits, the file goes nowhere); code looks for the claim's name,
institution, title and year and lists registration numbers. The text joins the fingerprints (a photo and a
PDF of the same certificate match) and feeds the AI check for scanned PDFs. Production needs migration
202611250007. Details: [CLAIMS.md](CLAIMS.md).

## R4: CareerForge workshops with verifiable certificates - verified on development, 24 November 2026

Admins create workshops, assign trainers and record the trainer agreement reference; learners enroll with
name consent; trainers record attendance and scores after the start and issue certificates once, after the
end, only to those who qualify; admins revoke with a reason. Public checks at `/certificates/<id>` show
minimal fields and revocation; valid certificates join the checked-profile page. Attendance-only and
assessed certificates are distinguished and never imply accreditation. No AI. Production needs migrations
202611250005 and 202611250006. Details: [WORKSHOP_CERTIFICATES.md](WORKSHOP_CERTIFICATES.md).

## R1 part 5: checked-profile page and CV trust marks - verified on development, 24 November 2026

An opt-in, unlisted page (`/v/<random id>`) lists only checked facts with method and date; the
saved CV marks reviewed entries, lists languages and prints the link; published portfolio sites link
to it. Facts edited since their review drop out; new link and switch-off take effect immediately. No
AI. Production needs migration 202611250004. Details: [CLAIMS.md](CLAIMS.md).

## R1 part 4: language proficiency - verified on development, 24 November 2026

Profiles list languages at a CEFR level (or Native) with an optional test result; code converts IELTS,
TOEFL (both scales), Duolingo, Cambridge, DELF/DALF, TCF and Goethe results into the level they
support, warns the user while typing, and shows the reviewer claimed vs supported level and result age.
Languages are claims with the same proof, fingerprints, links and review. Also fixes a 15-second hang
(and misleading message) when approving a record edited after its proof. No AI. Production needs
migrations 202611250002 and 202611250003. Details: [CLAIMS.md](CLAIMS.md).

## R1 part 3: proof integrity (reused, edited and forged proof; issuer links) - verified on development, 24 November 2026

The review queue now recomputes every proof file's fingerprint on the admin side (the one sent with
an upload can be forged; a mismatch is flagged in red) and shows matches with other accounts: the
identical file, the same PDF text, the same certificate number, and near-identical images (re-saved
copies or the same design with an edited name). Owners can add public verification links from known
issuer sites only; Coursera course certificates are confirmed with Coursera automatically (holder,
course, date), others are opened by the reviewer. No AI or credits used. Unit and live checks passed;
production needs migration 202611250001. Details: [CLAIMS.md](CLAIMS.md).

## M9: Career assistant - verified on development with the test AI, 23 November 2026

`/career-assistant` answers career questions with only the parts of the profile the user ticks
(profile and skills with trust badges, work and education, career matches). OpenAI (`gpt-6-luna`)
when an OpenAI key is set, otherwise the existing DeepSeek/OpenRouter provider; plain-text replies
with allow-listed internal links; 20 messages per day; chats saved to the account (26 Nov, migration 202611260001: sidebar of past chats, rename, search, delete). Moves from Stretch to Pilot.
Built on PR #23. Production needs 0004 to 0009. Details: [ASSISTANT.md](ASSISTANT.md).

## R1: Project interviews - verified on development with the test AI and test GitHub, 23 November 2026

Students prove a public GitHub project with a one-time code, then answer four AI-written questions
about exact lines of their code (quotes copied by code) within a 20-minute database deadline. The
reviewer's AI review re-reads the repository at the recorded commit, flags forged questions, scores
answers 0-2, and a human decides. Also fixes rejected claim rows turning pink (a class collided with
the tracker's `.status-rejected`). Built on PR #22. Production needs 0004 to 0008.
Details: [PROJECT_INTERVIEWS.md](PROJECT_INTERVIEWS.md).

## M2: Career analysis - verified on development with the test AI, 23 November 2026

`/career-analysis` ranks all 39 careers for the user and shows one in detail: a code score from
the career roadmap (Critical = core foundations, Important = later core topics, Optional never
counts) and the user's evidence (proven 1.0, profile 0.8, learned on a roadmap 0.7, in progress 0.3),
gaps by priority with links to learn, and an optional AI coach whose priorities must be real gaps.
Career analysis moves from Planned to Pilot. Built on PR #21. Production needs 0004 to 0007.
Details: [CAREER_ANALYSIS.md](CAREER_ANALYSIS.md).

## M6: CV analysis against a job - verified on development with the test AI, 23 November 2026

`/cv-analysis` scores the saved profile against a saved job, any listing or a pasted posting:
skills (proof counts more), experience, role fit and education, with next steps, all in code.
"Explain with AI" recomputes the score on the server and a code guard removes AI claims that are
not in the profile. CV analysis moves from Planned to Pilot. Built on PR #20 (migration order).
Production needs 202611240004, 0005 and 0006. Details: [CV_ANALYSIS.md](CV_ANALYSIS.md).

## R1: AI-drafted, admin-approved skill checks for any skill - verified on development with the test AI, 23 November 2026

Admins draft five timed questions for any skill at `/admin/skill-checks` (with the AI or by hand);
plain code blocks weak or broken questions; publishing creates the next version of that skill's
server-graded check, without explanations. Students take checks for any published skill on their
profile; passing marks it Verified. Only the latest version can be started and earlier passes stay
valid. Built on PR #19 (migration order). Production needs 202611240004 and 202611240005.
Details: [SKILL_CHECKS.md](SKILL_CHECKS.md).

## R1 part 2: AI proof check in the review queue - verified on development with the test AI, 23 November 2026

Admins can ask the AI to read a proof file (PDF text or photo); plain code compares the name,
institution, title and dates with the claim and shows match / mismatch per field. Only admins can
run and store checks; results are hints, cached per file, 60 per admin per day. A development-only
test AI (`AI_FAKE=1`) lets the flow be clicked through without credits; the live check passed with
it. Still to verify with the real AI once OpenRouter credits are added. Production needs migration
202611240004. Details: [CLAIMS.md](CLAIMS.md).

## R1 part 1: proof, review and trust badges; profile strength ring - verified on development, 23 November 2026

Every education record, job and skill now has a trust level (Self-declared, Proof submitted,
Reviewed, Verified, Not accepted, Changed since proof). Owners upload private proof at
`/account/verification`; admins review it at `/admin/claims` with a duplicate-file warning and
a required reason to reject; every decision is kept in an append-only history. Passed React/SQL
checks show as Verified. The profile tab is reorganised around a profile strength ring with a
single next step. Live check `scripts/verify-claims-live.mjs` passed on development (ring
60% → 90%). Production needs migration 202611240003. Next: AI document checks (part 2).
Details: [CLAIMS.md](CLAIMS.md).

## First AI: profile autofill and Generate with AI (DeepSeek via OpenRouter) - verified on development, 23 November 2026

The profile's "Have a CV?" card now works: upload a PDF/Word CV or write about yourself,
DeepSeek's model (through OpenRouter) suggests details, education and work records,
plain-code grounding removes anything not in your own text, and you tick what to save (as
self-declared). The CV & Portfolio **Generate with AI** button uses the same pipeline.
Per-user and site-wide daily limits, a 30-day cache and the prompt/model record live in the
`ai_runs` migrations (report 15.1–15.5). Unit tests (fake provider), lint, typecheck and
build pass. Live on development (`scripts/verify-ai-live.mjs`): CV read in 4.5 s, review,
save, cache hit on the same CV and builder generation, two AI calls in total. Production
needs both migrations and the key. Next under R1: claim records and verification badges.
Details: [AI.md](AI.md).

## The ring moves by itself; the light theme is white and black - verified locally, 22 November 2026

Workshops: a horizontal topic bar with names above the ring, a ring that moves on every
five seconds and waits while it is used (with a remembered pause), and arrows only for
the keyboard. The light theme is white and black, with the background animation in black
ink. Details: [WORKSHOPS.md](WORKSHOPS.md), [THEMES.md](THEMES.md).

## A 3D ring for Workshops and a light theme - verified locally, 22 November 2026

Workshops opens with a 3D ring (the front card is the biggest; wheel, drag, swipe,
keyboard) above the full list, and its topic rail moved to the right. The whole site
has a light theme with a button in every header and in the command palette; dark stays
the default and unchanged. Details: [WORKSHOPS.md](WORKSHOPS.md), [THEMES.md](THEMES.md).

## Livelier Workshops and a weekly alert - verified locally, 22 November 2026

Every workshop now has a related photo (36, CC0 or public domain, served locally
and credited). New photo spotlight, topic banners, a row of live sessions, *Surprise
me* and short entrance motion. The weekly check opens, updates and closes one GitHub
issue instead of only writing to a log. Microsoft Reactor listings are not collected
automatically because its terms do not clearly allow it. Details: [WORKSHOPS.md](WORKSHOPS.md).

## Workshops and a reorganised All features - verified locally, 22 November 2026

New `/workshops`: topic rail, spotlight, search, filters, details, account
bookmarks, calendar export and private submissions, with 20 hand-checked
resources, 6 verified Microsoft Reactor sessions and DataTalks.Club's live
calendar. Learners can add workshops and suggest them for operator review. Roadmaps
link to matching practice by stable id. Migrations
`202611230001_workshop_bookmarks` and `202611230002_workshop_suggestions` are in production. Details and evidence: [WORKSHOPS.md](WORKSHOPS.md).

`/features` now groups working tools by purpose (Learn, Show it, Find work, Your
space) with one true line from the learner's records each, search, and planned
modules apart under *Coming later*. It has its own icon. *Project ideas* opens
the real project list; `/projects` redirects there, so seven modules remain planned.

## CV & Portfolio workspace polish - verified locally, 22 November 2026

The document builder now reads as one organised studio rather than a loose row of
controls. Its command bar separates document/save/live status, primary Notes and
Publish/Manage actions, and quieter saved-profile account tools. The editor,
view/theme/CV controls, guidance and preview form coherent bordered surfaces;
document theme choices remain isolated from CareerForge workspace chrome.

The Notes control is now a labelled 48px action with an icon, state description
and chevron. On desktop the notes column animates away while the preview expands;
at 1000px and below the one-column panel collapses vertically, and phone actions
stack without horizontal overflow. The control exposes `aria-expanded` and
`aria-controls`; the full notes region becomes `aria-hidden` and `inert` while
collapsed, so hidden fields cannot receive focus. Draft and preview edits remain
mounted and survive every toggle. Reduced-motion preference removes layout,
panel, chevron/action transitions and the save-status pulse while preserving the
same final state. The publication panel, autosave, public website, print and
saved-profile/reviewed-publication contracts are unchanged.

Evidence: ESLint, strict TypeScript, all 192 unit/render tests and
`npm run build:offline` passed. The builder-only authenticated browser run passed
at 320, 768, 1440 and 1920 CSS pixels, including pointer and Enter/Space toggles,
ARIA control/state semantics, hidden-focus denial, retained notes and preview
edits, expanded desktop preview width, reduced motion, CV/print controls,
autosave/publication regressions and no horizontal overflow. Its temporary account
and related records were removed. No database, API, dependency or document-theme
change was required. Physical-device and assistive-technology audits remain open.

## Simpler roadmaps and free course library - verified locally, 22 November 2026

Owner feedback: the roadmap was chaotic. The graph canvas, setup form and
dashboard are replaced by one scrolling map per roadmap with a side panel. The
catalogue grew from 2 paths to 90 original roadmaps (about 2,200 topics, 286
project briefs, short lessons with self-tests) plus 1,194 free courses and 457 tutorials from openly licensed
lists. Shared topics count in every roadmap. roadmap.sh's data was requested but
its licence forbids reuse, so it is linked only. `@xyflow/react` was removed. No
migration; existing progress carries over.
Details and evidence: [LEARNING_ROADMAP.md](LEARNING_ROADMAP.md).

## Interactive roadmap graph - verified locally, 21 November 2026

The Roadmap tab's default view is now a roadmap.sh-style interactive graph
(`@xyflow/react`): spine of phases, topic cards with dotted connectors, a fork
into specialisations that rejoin at the career phase, zoom/pan/mini-map/fit,
search-and-jump, prerequisite-chain highlighting, focus mode, next-topic jump,
keyboard navigation and status-coloured cards; the timeline stays as *List*.
Learners can reset a path's progress (two-step, goal kept). Python grew to 61
topics with an Advanced phase (decorators, context managers, asyncio,
concurrency, algorithms) plus type hints, packaging, closures and regex.
Superseded on 22 November by the simpler roadmaps above.

Evidence: lint, strict TypeScript and 199 unit/render tests (incl. 6 layout and
the reset handler) passed; Edge QA at 1440/390px (no console errors, no node
overflow, no horizontal scroll, all 61 topics reachable by Tab and scrolled into
view, viewport kept across the topic dialog); `test:account:live --learning-only`
passed against development including the new graph, reset and foreign-origin
checks; 200/200 learning links resolved. No migration is needed.

## Production release of roadmap, web path and builder websites - 21 November 2026

The hosted project (`gmrribyxcpcmqlqhdwea`, used by https://careerforge-phi.vercel.app)
was migrated with the checksum runner after both migration validators passed
against it in rolled-back transactions. Its ledger had been missing
`202611190001_live_job_postings` and `202611190002_job_experience_level`, whose
schema was also absent although the deployed code expected it; those were applied
together with `202611210001_learning_progress` and `202611220001_portfolio_sites`
in one transaction. All 12 migrations are now recorded and the new tables have RLS.
PR #5 was then merged; CI passed and Vercel deployed `c6ae196` to production.
Anonymous production checks passed: health/home/login 200, private learning and
builder pages show the loading screen and redirect to login without private
content (same as existing pages), learning and portfolio-site APIs return 401,
unknown and malformed `/u/` addresses return uncached noindex 404s. The account
live suite is not run against the hosted project by policy (it writes users directly).

## Builder websites, web guided path and skill map - verified locally, 22 November 2026

Users can save the visual CV & Portfolio builder to their account (autosave,
revision-checked) and publish it as a personal website at `/u/<address>`,
update it, or take it offline ([PORTFOLIO.md](PORTFOLIO.md)). A second guided path,
JavaScript & Web Development (46 topics, React/Node.js specialisations, 8
projects), joins Python, and the roadmap's overview is now a connected Skill map
with prerequisite lines, status colours and the highlighted route to the next
topic ([LEARNING_ROADMAP.md](LEARNING_ROADMAP.md)). Stale builder live checks were
updated after the 10 November CV-style change.

Evidence: lint, strict TypeScript and 192 unit/render tests passed; both migration
validators passed in rolled-back transactions; `202611220001_portfolio_sites.sql`
was applied to development; the complete `test:account:live` suite passed against
development (profile, assessments/CV, portfolio, builder publishing, learning
journey incl. web path and Skill map, features, tracker, passwords, accounts);
176/176 learning links resolved. Production was migrated on 21 November (see above).

## M5/R3 - Personalised learning roadmap - verified locally, 21 November 2026

The Learning roadmap tab is now a learner journey: dashboard with continue
cards and a searchable catalog; a deep, original Python guided path (52 topics,
10 phases incl. backend/data/ML/automation specialisations, 12 projects, 103
verified free resources); deterministic personalisation by goal, level, weekly
hours and format; prerequisite-aware next steps and weekly plans; topic dialog
with completion criteria; owner-only progress persistence; project tracking with
portfolio-entry hand-off; and career roadmaps showing graded skill evidence.
The product-evolution map moved to `/learning-roadmap/product` inside the tab.

Evidence: lint, strict TypeScript, 180 unit/render tests and the offline
production build passed; `db:validate:learning` passed against development in a
rolled-back transaction; browser QA at 1440/820/390px showed no console errors
or horizontal overflow and correct dialog focus/Escape behaviour;
`check:learning-links` resolved 103/103 URLs. Details and limits:
[LEARNING_ROADMAP.md](LEARNING_ROADMAP.md).

The migration is applied to development (owner-approved) and the focused live
journey (`test-account-live.mjs --learning-only`) passed against real Auth and
data. Production was migrated on 21 November. Not yet done: only Python has a guided path;
portfolio hand-off is a prepared entry, not normalised records; career gaps use
per-listing skills, not aggregated market frequencies. The full live suite now
passes profile, assessment/CV and portfolio stages but stops at the supplied CV &
Portfolio builder check (`.cv.modern h1` not found), which is outside this change.

## Autonomous roadmap and search release - deployed 21 November 2026

PR #2 merged the verified release branch into `main` at `60687cc` after its
exact-head GitHub `verify` job passed. Main then advanced to `55c45fd` with
official immutable Node 24 action pins and the corresponding roadmap evidence;
that exact commit's CI passed in 2m30s, including all 38 browser cases. Final
Vercel deployment `dpl_HZg51G5MRZWeE8QXBSCX1e4bFXxB` reached READY and the
permanent production alias is **https://careerforge-phi.vercel.app**. Vercel
remains connected to the isolated, hardened preview Supabase backend; production
Auth was not silently substituted while its provider policy is weaker.

Unauthenticated live HTTPS checks passed the homepage, health route, robots and
sitemap. The homepage returns its descriptive title/summary, canonical production
origin and `index, follow`; `robots.txt` allows public documents and points to the
one-URL sitemap. Auth, private workspace, roadmap compatibility, jobs, shared
portfolio and API checks return `noindex, nofollow`. A deliberately weak,
non-creating registration payload returned 400 with the shared password rule.

Final source evidence: roadmap.sh live sync, Prisma generation, ESLint, TypeScript,
149 unit tests, the 49-page offline build, exact-head GitHub CI and a fresh
zero-vulnerability npm audit passed. Eighteen focused desktop/mobile auth,
navigation, private-route and missing-page browser cases reported passed locally;
the known Windows runner cleanup stall required stopping the completed process.
The production database's ten migration versions and checksum ledger were already
aligned and the product-evolution RLS/RPC contract passed before release.

Google Search Console verification remains owner-controlled: no placeholder meta
tag is emitted until `GOOGLE_SITE_VERIFICATION` receives the real content value.
Supabase Free still cannot enforce native breached-password screening, so direct
public Auth API calls remain outside the application-level HIBP guard. Hosted live
job refresh is not scheduled; location/experience text heuristics can miss unusual
wording. These limitations remain explicit release follow-ups.

## Search discovery, password hardening and schema reconciliation - verified 20 November 2026

The public landing page now has one production canonical origin, a descriptive
title/summary, index/follow metadata, Open Graph URL, generated `robots.txt` and
`sitemap.xml`, and optional Google Search Console verification through
`GOOGLE_SITE_VERIFICATION`. Account, recovery, workspace, API and shared-portfolio
surfaces retain page/header `noindex`; page routes remain crawlable so bots can
observe that directive, while API and callback endpoints are excluded from crawl.
The sitemap intentionally contains only the public landing page.

New registration and password updates now share an exact 12-128 character policy
with lowercase, uppercase, digit and Supabase-supported ASCII symbol requirements.
The server checks candidates through the free Pwned Passwords k-anonymity range
API: only a five-character SHA-1 prefix leaves the server, padded responses are
bounded and parsed locally, and timeout/malformed/unavailable checks fail closed
before Auth writes. Recovery verifies the user first; login accepts legacy password
shapes so existing accounts can rotate safely. The hosted preview Supabase Auth
policy was aligned to the same strength rules. Native provider-wide leaked-password
protection remains disabled on the Free plan, so direct public Auth API calls are
outside the application guard; this limitation is documented rather than hidden.

Production migration drift was resolved without guessing SQL. Exact sources for
`202611190001_live_job_postings.sql` and
`202611190002_job_experience_level.sql` were recovered from retained DDL logs and
their SHA-256 values match the production ledger byte-for-byte. The empty Supabase
history was repaired for the nine already-applied migrations, only
`202611200001_product_evolution.sql` was then applied, and its exact checksum was
recorded. Production now has ten aligned versions. Live contract inspection and a
rollback-only integration test passed tables, indexes, four RPCs, RLS/grants,
idempotency, owner isolation, direct/anonymous denial and three-user aggregation;
no test users or signal rows remain.

Verification on the release branch: ESLint, TypeScript, 131 unit tests, the
49-route offline production build and a live Pwned Passwords fixture check passed.
The final registration policy case passed on desktop and mobile. An earlier full
offline browser run completed all 38 cases, but the local Windows Edge runner did
not exit after reporting them and required manual shutdown; exact-commit GitHub CI
remains the clean browser release gate. Those application commits were subsequently
merged and deployed as recorded above; Google verification still needs the owner's
Search Console token.

## Living learning roadmap and autonomous evolution - verified locally, 20 November 2026

The existing private `Learning roadmap` destination now opens a product-evolution
experience at `/learning-roadmap`; the original role-gap planner remains available
through `My learning plan`. The product view includes a connected graph and
Now/Next/Later board, keyboard search and view shortcuts, repository-proof drawer,
self-healing feed, aggregate upvotes and private friction reports. Desktop and
mobile layouts were visually reviewed with no runtime errors or horizontal overflow.

Added a versioned roadmap schema and six roadmap.sh-aligned tracks. The sync command
establishes a bounded upstream topic baseline and will flag only topics introduced
after that baseline as `upstream-new`; it does not fabricate product nodes from
upstream headings. Added privacy-minimized client diagnostics for unhandled errors,
slow/failing same-origin APIs, rage clicks, empty searches and opted-in abandoned
flows. Raw messages, query strings, click coordinates, career content and user IDs
are not transmitted. Public summaries are aggregate-only; diagnostic summaries
require at least three affected accounts.

Added a weekly/on-demand review-first Codex workflow. It syncs upstream topics,
exports bounded aggregate signals, permits one evidence-backed improvement, runs
the full verification suite and opens a human-review pull request. Codex receives
no repository token; the token is scoped to the final PR step. Live execution still
requires the GitHub `OPENAI_API_KEY` secret and Actions permission to create pull
requests. The Supabase migration was subsequently applied to preview and production;
its tables, indexes, RPCs, grants, RLS and rollback-only multi-user contract passed,
with no retained test identities or signal rows.

The Next security agent upgraded Next.js and `eslint-config-next` from 16.4.2 to
exactly 16.4.6 and recorded `experimental.agentUpgrade = "security"`. The safe npm
audit fix also updated `fast-uri`. On 21 November the remaining `effect` advisory
was removed without npm's proposed breaking Prisma downgrade: a narrow root
override moves Prisma 7.10.1's transitive pin from 3.20.0 to patched 3.22.2.
Prisma Client generation, lint, TypeScript, all 149 unit tests, the 49-page offline
production build and a zero-vulnerability npm audit pass on the exact lockfile.
The live-jobs work was merged with the roadmap release; exact-head CI, PR merge and
the explicit Vercel deployment all completed as recorded above.

## R2 - Real job listings - Verified locally, 19 November 2026

Owner request: real jobs from real APIs covering Lebanon, the region and the
world, using the supplied free Himalayas key and no paid services. Delivered
server-side ingestion (`npm run jobs:ingest`) from Himalayas (remote jobs open
to Lebanon), Workable (Valsoft, Infoquest - Beirut) and Greenhouse (Careem,
Tamara - MENA). Additive migration `202611190001_live_job_postings.sql` extends
the catalog with provenance, dedupe key, region and freshness; RLS hides
expired or 7-day-stale listings while keeping owners' saved history. `/jobs`
gains region and live/demo filters, paging, attribution, unchanged apply links
and matched/total skill counts. Contract, terms and evidence: [LIVE_JOBS.md](LIVE_JOBS.md).

Evidence: 110 unit tests, lint, TypeScript, production build, `test:rls` (new
live-listing checks) and three passes of the new `test:jobs:live` browser check;
two real imports stored 191 listings with no duplicates. `test:account:live`
fails at the pre-existing `/cv/saved` overflow assertion, reproduced on the
unmodified baseline. Those import counts remain historical development evidence.
The exact migrations are now aligned in preview and production and the code is
deployed, but hosted ingestion is not scheduled and no hosted count is claimed.

Owner feedback fix (same day): senior roles shown as junior, "remote" roles that
were US/LATAM/Europe-only, and Himalayas links whose job was gone. Levels are now
inferred deterministically (title, explicitly requested years, then source tag;
never lowered below the tag) and stored in `experience_level` (migration
`202611190002`) with a level filter. Remote listings whose title or text limits
applicants to other countries, and Gulf roles reserved for other nationals, are
excluded at import. Stored Himalayas jobs missing from recent pages are looked up
by title within their company and closed when removed or restricted. Evidence:
116 unit tests (rules built from real listings), lint, TypeScript, production
build, `test:rls` (level constraint), three `test:jobs:live` passes (level filter,
no senior-titled entry roles, layouts); real import: 177 listings, 16 restricted
excluded, 6 removed jobs closed. Text heuristics can still miss unusual wording.

## Isolated hosted preview deployed — 16 November 2026

Reviewed all remote branches and PRs. Preview PR #1 was already merged; synchronized
local `main` to `7ff15ac`, including the later profile, CV and Auth improvements.
Connected the official Vercel/Supabase CLIs after owner authorization. Created the
Vercel Hobby project `careerforge` and reserved `careerforge-phi.vercel.app`.

The hosted MVP uses Supabase user sessions/RLS and does not need privileged
PostgreSQL URLs. Removed their deployment/generation requirement while retaining
local administration tooling. CI explicitly blanks both connection URLs. All 98
unit tests, lint and the actual deployment build/TypeScript pass without them.
Local build initially found stale generated Auth route types from October; cleared
only that generated cache and the rerun passed.

Created a separate Free organization and empty `CareerForge Preview` backend,
applied all seven checksum-tracked migrations and verified RLS on all eight public
tables. Set only its HTTPS Site URL and exact callback; email confirmation and
undeclared Auth settings were preserved. Vercel preview settings contain only the
three public client/origin values; no direct URLs or privileged keys were uploaded.
Frankfurt functions match the new backend region. Published the CI-verified source
commit `5b29201` at **https://careerforge-phi.vercel.app**. Vercel required its first
deployment in the Production slot; both hosting slots use only the isolated test
backend. The corrected deployment is `dpl_2EtzAhw1iGTusp2Tu3q2JLc6mE6h` (READY).
GitHub CI passed all checks, including 98 unit and 38 desktop/mobile browser cases.

Live HTTPS checks passed: guest/API protection, secure HttpOnly login sessions,
profile/history persistence, precise GPA, revision/idempotency behavior, saved CV,
tracker saves/status/removal, cross-user API/direct-RLS isolation, password update,
old-password rejection, logout and actual desktop/mobile sign-in/layout. All
temporary confirmed QA users were deleted and cleanup confirmed. Reviewed the
actual hosted desktop/mobile screenshots. An initial key-selection helper chose
the display prefix; selected the actual public `api_key`, validated it against
Auth settings and rebuilt without cache before the passing live run.

Email confirmation remains enabled. Real inbox delivery was not tested; the new
backend uses Supabase's default team-only test mailer. Custom SMTP is required for
public confirmation/reset delivery. Existing local accounts are not copied into
the preview. Resource identities, approval-review outcomes and verification limits:
[PREVIEW_DEPLOYMENT_2026_11_16.md](PREVIEW_DEPLOYMENT_2026_11_16.md).

## AUTH.UX2 - Smooth account-mode transitions - Verified locally, 11 November 2026

Owner requests animation between Sign in and Create account. Root cause: the
whole auth shell and mode switch remount on each route, so a CSS color change
cannot slide continuously. Share their shell in an `(auth)` route-group layout,
retain route URLs and keyed independent form state, animate a persistent selected
indicator and incoming form content, and honor prefers-reduced-motion. Keep mode
links as native links and preserve modifier-click, browser history and form reset.
Acceptance: indicator animates both ways without shell remount; form entrance is
subtle; reduced motion disables animations; routes/titles/confirmation/recovery
and failure paths still work; desktop/mobile fit.

Delivered: shared AuthFrame/layout keeps the shell and selected indicator mounted;
300ms transform slides the green indicator both ways, 260ms fade/6px entrance
animates incoming form/story content. Mode links retain scroll position and native
link/history behavior. URLs and provider behavior are unchanged; forms still reset
on route changes. Reduced motion uses static selected backgrounds without entrance
or indicator animation; no new dependencies or animation timers.

Evidence: full lint, TypeScript, 97 unit tests, offline production build and
`git diff --check` passed. All 18 selected desktop/mobile browser checks passed:
actual transition events in both directions with indicator DOM continuity,
reduced-motion behavior, browser Back/current state, register/login errors and
confirmation, recovery, keyboard/reflow and sampled contrast. Initial run had two
contrast-sampler failures because it reads ancestor backgrounds rather than the
moving sibling indicator. Reduced-motion mode now uses a static link background;
the full rerun passed. No live emails/provider-account tests, physical-device or
cross-browser animation audit. Local commit only; not pushed/deployed.


## AUTH.UX1 - Distinct sign-up and login - Verified locally, 11 November 2026

The existing routes use distinct APIs but shared nearly identical presentation.
Scope: explicit purpose-specific headings and story copy, visible account-access
switch, registration-only password confirmation and email-confirmation guidance,
login-only recovery links, distinct metadata and fresh form state on route changes.
Preserve provider/server authorization and enumeration-safe confirmation wording.
Acceptance: registration validates matching passwords before calling only register;
login calls only login; mode switches clear passwords/errors/confirmation state;
errors retain inputs, pending blocks duplicate edits/submissions; confirmation and
recovery stay usable; desktop/phone layouts and existing private-route gates pass.
Delivered: separate Sign in/Create your account headings, purpose-specific story
copy, a 44px account-access navigation switch with current-page semantics, route
titles, registration-only confirm-password field and confirmation guidance,
login recovery links and keyed form mounts. Mismatched passwords focus the
confirmation field and never reach the register API. Pending requests disable
credentials; failed requests retain edits. Server/API behavior is unchanged.

Evidence: full lint, TypeScript, all 97 unit tests, offline production build and
`git diff --check` passed. All 16 selected offline desktop/mobile browser cases
passed (auth, recovery, keyboard/reflow and sampled contrast). Auth cases cover
register payload excluding confirmation, mismatch denial, confirmation state,
failed-register input retention, separate login errors, fresh fields/errors after
mode switches and anonymous private-route denial. Reflow checks include 320,
360 and 640 CSS pixels. No live email, provider/account creation or actual inbox
verification was run. No auth-provider/database changes. Local commit only;
not pushed or deployed. Windows runner cleanup stalled after all cases passed;
terminated only its isolated test-server PID, then the runner exited 0 with
`16 passed`. Existing development server and browser were preserved. Existing
release email-delivery gates remain open.


## M6.T1 - Professional bullet CV template - Verified locally, 10 November 2026

Owner requests replacing the default CV appearance with the supplied
`2025-template_bullet.docx`. Inspected its OOXML: centered name/contact and
section headings, education first, organization/location and role/date rows,
bullets, Leadership & Activities, Skills & Interests, Calibri and Letter paper.
Template prose is reference content, not operating instructions or applicant data.
This request authorizes changing the supplied builder's CV presentation; preserve
portfolio controls, other CV styles, sample labeling and private account boundaries.

Acceptance: professional bullet is the default CV style; editable education,
experience, leadership, skills/languages/interests and existing projects remain
usable; no fabricated template institutions or claims; mobile/desktop fit;
print/PDF has plain text, no photo or editor controls, and sensible page margins.
Verify editor changes survive style switching and multi-page printing works.
Saved-profile `/cv/saved` remains the separate evidence-filtered CV tool.
Delivered: Professional bullet is the default CV style; centered name/contact and
headings, education-first layout, organization/location and role/date rows,
editable bullet points, leadership activities, optional education details and
skills/languages/interests. Existing projects remain available. Added a clean
Preview layout toggle. Modern/ATS-safe and web portfolio stay available; their
shared fields retain edits across switches. Uses local Calibri/Arial fallback,
Letter paper and page margins for this template; exact Word font rendering varies
by installed fonts. Existing `/cv/saved` appearance is unchanged.

Evidence: full lint, TypeScript, 97 unit tests and production build passed.
Isolated production-browser harness passed at 360/1440 CSS pixels: default style,
add/edit/remove education/activity/bullets, languages/interests, cross-style state,
portfolio rendering, no horizontal overflow/runtime errors, clean preview and
print controls hidden. Both fixture PDFs contain one page; a long-entry stress
fixture flows across three pages. Desktop/phone template screenshots reviewed.
The temporary fixture route was removed before the final build. Initial preview
verification exposed a Windows stylesheet encoding problem (fixed); the existing
dev server then repeatedly reloaded, so final UI verification used an isolated
production server, which was stopped after checks. No live-auth retest or physical
printer check. No data model, provider or publication changes.

Local commit only; no push/deployment. Builder content remains sample/tab-local,
not saved or assessed account facts. Next: connect genuine profile/import data
under the existing review, persistence and evidence contracts.


## P2.4 - CV-first profile entry - UI milestone verified, 10 November 2026

Scope: owner-requested profile entry with existing-CV and no-CV choices, preserving
manual profile editing and the supplied `/documents` builder. Implemented a local
PDF/DOCX picker with 5 MB limit, replacement/removal, clear privacy/status copy,
a manual-entry link and Create CV navigation. AI and private storage are not
connected: the picker does not upload, read, persist or extract any document.
Builder edits remain tab-local and do not populate the saved profile.

Acceptance verified: both choices precede profile details; unsupported, empty and
oversized files show errors; selection/replacement/removal never sends an upload
or changes profile fields; Create CV targets `/documents` and respects unsaved-edit
protection; failed manual saves retain edits and successful mocked saves update
the profile. Isolated browser harness passed at 360 and 1440 CSS pixels with no
horizontal overflow or runtime errors; phone screenshot reviewed. Temporary fixture
route was removed before build. Live authenticated persistence was not retested.

Evidence: full lint, TypeScript, all 97 existing unit tests, production build and
`git diff --check` passed. Unit tests initially failed inside the restricted Windows
sandbox (`uv_os_get_passwd` ENOMEM); the approved unrestricted rerun passed. The
browser harness initially needed its alert selector scoped to exclude Next's route
announcer, then passed both widths. Local source only; no push or deployment.

Remaining: secure private server upload/storage, document parsing and server-only
AI integration with review-before-save are future work. This milestone completes
the entry UX, not CV import. No provider calls or database changes.

## Preview release preparation — 30 October 2026

Owner authorized deployment preparation. Created `preview/careerforge-20261030`
and committed the verified experience as `e335f16`; main is preserved. Prepared
the existing profile-history source with nine API/schema tests, bringing the
local suite to 97 passing tests; Prisma generation, lint, TypeScript/build and
the 34 offline browser cases pass. Pending history SQL and RLS/constraints passed
a fully rolled-back development transaction. No migration was permanently applied.
Node 22 is pinned and preview branches trigger CI. The owner then explicitly
approved the repository/source/history upload; release commit `55a9be2` was pushed
to the preview branch and its remote ref was verified. Hosting/database account
connections are still required. Initial GitHub CI passed install, generation,
lint, type checking, unit tests and build; 32 browser cases passed and two exposed
a fixture mismatch. Public variables from a local `.env` had been compiled into
the local build. Added `build:offline` to blank them before compilation; the
unconfigured Auth test now checks its exact sanitized 503 response, private-data
absence and no-store policy. Product authorization is unchanged. Explicit offline
build/TypeScript, targeted lint and all 34 browser cases passed locally; CI reruns
when this correction is published. Playwright also now reports individual failures
in GitHub check annotations. Details:
[PREVIEW_RELEASE_2026_10_30.md](PREVIEW_RELEASE_2026_10_30.md). No deployment yet.

## Local error fixes — 30 October 2026

Fixed valid fractional GPA submission, the history-editor focus/lint dependency,
and ambient CSS continuing behind dialogs when canvas is unavailable. Corrected
generated-report linting and omitted unit/browser test coverage. Full lint is
clean; TypeScript/build, 88 local unit tests and 34 desktop/mobile browser cases
passed. The history editor was also exercised in an isolated browser harness.
Production preflight still needs the real HTTPS `APP_ORIGIN`; local development
does not require it. Details and verification limits:
[ERROR_REVIEW_2026_10_30.md](ERROR_REVIEW_2026_10_30.md). No deployment or database changes.

## Navbar visibility correction — 30 October 2026

The public `/` route now always renders the supplied landing page and floating
island navbar, including when session cookies are present. The private overview
moved to `/dashboard`; Overview links, sign-in entry, retries and live-suite
destinations were updated. Homepage rendering no longer waits on Auth/profile
reads. The dashboard retains server authentication, no-store and noindex.
Production build/TypeScript, targeted lint, all 85 unit tests and all 22 selected
desktop/mobile browser cases passed, including session-cookie navbar visibility,
fixed position after scroll and dashboard guest denial. This is local source
verification; no new live-account test or deployment was performed.

## Supplied experience update — 30 October 2026

Applied all eight supplied UI files to the existing app, including the public
homepage, responsive navigation, shared ambient background and command palette.
Preserved existing local work, document workspace integration and unsaved-profile
navigation protection. Build/TypeScript, targeted lint, 84 unit tests, 16 selected
desktop/mobile browser cases (with the corrected mobile test rerun), development
hydration checks and isolated shell browser checks passed. Integration details,
acceptance evidence and limitations: [SUPPLIED_EXPERIENCE_UPDATE.md](SUPPLIED_EXPERIENCE_UPDATE.md).
Local source only; no deployment or new authenticated-backend verification.

Owner follow-up: retained the supplied design against the two island-navigation
references; matched F/ branding, reduced canvas/blur/repaint work, cached scroll
measurements and batched pointer effects. Native dialogs now hold background
scroll/motion and the mobile menu focuses Close. The final build/TypeScript,
targeted lint and 20 desktop/mobile browser cases passed. Performance evidence and
measurement limits are in the same experience-update document.

Updated: 29 October 2026. Initial audited baseline: `6d63b9e`; subsequent
verified increments are recorded below.

## Purpose and authority

This is the current delivery checklist and the starting point for every change.
It reconciles the implemented application with the requirements in
[`helper/CareerForge_Chat_Summary.md`](../helper/CareerForge_Chat_Summary.md)
and the larger [`helper/BUILD_PLAN.md`](../helper/BUILD_PLAN.md).
Earlier documents in this folder record individual increments; their old
"next" or "pending" sections are historical, not the current queue.

Follow the owner's instructions first, then applicable repository guidance.
The owner has authorized the existing npm web MVP and incremental delivery
instead of the original pnpm monorepo sequence. Preserve that decision.
This roadmap records future scope; it does not authorize paid services,
production migration, publishing, or automatic application submission.

Target: a polished, reliable product whose claims can be demonstrated. Passing
tests is evidence for the scenarios tested, not a promise of zero defects.
Do not label a task complete merely because its screen looks finished.

### Quality guidance update — 22 October 2026

Reviewed all nine pages of
[`Codex_NextJS_Production_Quality_Workflow.pdf`](../helper/Codex_NextJS_Production_Quality_Workflow.pdf)
and the owner's accompanying senior engineering/product instructions. Root
`AGENTS.md` now preserves their operational standards. This was a documentation
review, not a new code audit or verification of the software engineering report.

The owner's full-product priorities are M1 profile/onboarding, M2 career/skill
analysis, M3 academic/course planning, M4 job/skill matching, M5 personalized
learning/project recommendations, and M6 CV analysis/portfolio building. Existing
profile summaries, deterministic skill matching and fictional jobs cover only
parts of this scope. Normalized profile records, AI career analysis, academic
planning, adaptive learning roadmaps, secure CV parsing and portfolio publication
remain future work. Preserve the implemented tracker; course-failure simulation
and the AI assistant remain stretch goals. The current release boundary below
is unchanged; automated applications are not part of M1–M6 completion.

The newer instructions name Flutter while the older helper plan names Expo.
Resolve this against the actual report before scheduling mobile implementation.
Likewise verify the report's exact data/API contracts before implementing each
future module; this guidance review does not establish report-wide conformance.

## Current release boundary

23 October feature-organization increment: reviewed the actual report's scope,
module requirements and acceptance criteria against existing routes. Added a
private `/features` directory, grouped sidebar and ten dedicated Planned/Stretch
destinations. Every student tool now has a stable navigation/page target; My CV
remains separate. Scope and page ownership, including remaining M1–M7 requirements
and reserved role-restricted Admin work, are mapped in [FEATURE_MAP.md](FEATURE_MAP.md).
These destinations do not implement the future modules or change their status.
No fabricated results, enabled upload/submission controls or new paid integrations.

Verification: lint, types, 53 tests and production build passed; four desktop/mobile
public-entry and all-feature guest-guard browser cases passed. The development
temporary-account suite passed all ten planned destinations, active/no-store/noindex
states, collapse persistence, mobile last-item navigation and narrow reflow, alongside
existing profile/CV/tracker/account checks; test identities were deleted without mail.
Directory/mobile screenshots reviewed. A wrapping mobile step-number issue found
visually was fixed and separately checked at 320px. Full screen-reader/contrast and
physical-device audits remain open; no deployment or latest remote CI verification.

23 October owner UI correction: public visitors now have a homepage with login/
registration entry; workspace features require authentication. My CV has a
standalone sidebar entry. The React/SQL fundamentals-check pilot stores DB-graded
results and permits only selected, passed current checks into CV skills. This
supersedes the earlier public guest demo and automatic inclusion of self-reported
CV skills. It is not proof of mastery or broad assessment completion. Details:
[PUBLIC_ENTRY_AND_SKILL_CHECKS.md](PUBLIC_ENTRY_AND_SKILL_CHECKS.md).

Verification: additive development migration and Prisma generation completed;
53 local tests, lint, TypeScript, production build, database grading/RLS checks
and the final temporary-account suite passed. Of 28 initial browser cases, 23
passed and five outdated access/contrast/icon assumptions were corrected; all
five targeted reruns passed. Homepage/CV screenshots reviewed. No emails/AI
calls or production deployment. Broader assessment remains a pilot, not complete.

Product increment delivered under the 23 October instructions: private
saved-profile CV preview at `/cv`, with browser print/PDF output. It reuses
owner-scoped profile reads, no-store and noindex; empty sections are omitted and
text is escaped. This is a basic M6 slice, not uploaded-CV parsing, deterministic
CV/job analysis, AI tailoring, normalized work history, public portfolio or
versioned CV persistence. Unit checks verify source fidelity and safe escaping;
live temporary-account checks verified saved data, no-store/noindex, reflow at
320/1440 and PDF output. Anonymous browser access redirects to login. Existing
live profile/tracker/isolation/password/logout checks passed and temp identities
were removed; no email/LLM calls. Lint, TypeScript, 50 tests and production build
passed. Details: [CV_PREVIEW.md](CV_PREVIEW.md).

23 October execution update: follow the owner's autonomous completion instructions,
continue coherent implementation batches without recommendation-only stops, and
do not let hosting/credentials block independent product work. Report review
(actual helper PDF, sections 4–8, 18–20 and relevant FR/acceptance/grounding text)
confirms M1–M7 plus Admin as full scope; M8/M9 are stretch. The actual mobile
stack is React Native/Expo. Earlier M1–M6/Flutter guidance was incomplete; this
correction does not claim full report conformance or implementation. The owner
requires specific application/content approval before submission. Near-term
delivery remains a demonstrable web release, then richer profiles, portfolio/CV
and analysis. The prior month/week ranges were provisional, not verified deadlines.

Deliver a responsive web application for students and early-career developers:
sign up, confirm email, sign in, edit a private profile, browse seeded fictional
jobs, understand skill matches and gaps, save roles, and manually track progress
across devices. Deploy a demonstrable version after release checks pass.

Keep AI, live job search, automatic applications, native mobile, workshops,
and the larger academic/career modules outside this first release.
Profile skills remain self-reported; CV skills require the supported passing
fundamentals checks. Fictional jobs must stay clearly labeled.

### P3.1 skill-check keyboard focus — 28 October 2026

Implemented a focused keyboard improvement: starting a check focuses its
heading; cancel or successful submission restores the originating skill button.
Initial page loads keep normal focus; failed requests retain the form/answers.
Acceptance criteria are those three transitions without changing grading/access.
Lint, TypeScript, all 53 existing tests and production build passed. The sandbox
initially blocked tests with Windows `uv_os_get_passwd` ENOMEM; the authorized
outside-sandbox rerun passed. These tests do not exercise the new focus behavior;
authenticated browser and assistive-technology verification remain open. P3.1
remains partial. This is a local increment, with no deployment or database change.

## Status ledger

M1 education and experience foundation in progress — 29 October. Reviewed the
actual report FR-1.3/1.5, section 9.1 models, section 9.4 ownership and section 13
API contracts. Add private structured history under My profile, owner-scoped
education/experience APIs, revision-safe edits and retry-safe creates. The
saved-profile CV consumes these records with self-reported labels, explicit date
and GPA semantics, and unchanged assessment eligibility. Existing summaries and
the supplied builder remain separate; public snapshots are not expanded.
Contract: [PROFILE_HISTORY.md](PROFILE_HISTORY.md). This is partial M1 progress,
not complete onboarding, independent verification or full M6.
Verification pending; record migration, ownership, API/UI, CV/PDF and build
evidence before committing the coherent milestone.

Error review and fixes delivered — 29 October. The fresh console log showed a
browser-added body attribute, cz-shortcut-listen, causing a hydration diagnostic.
The attribute is absent from application code and server HTML. Tolerance now
covers only the html/body document wrappers. Regression tests reproduced the
body warning before the fix, confirmed both wrapper cases are quiet afterward,
and proved application-component mismatches still report a diagnostic and the
login form remains interactive. The child-fixture diagnostic in test logs is
intentional. No global console filtering or client-only rendering was added.

The review also reproduced section headings landing behind the sticky portfolio
navigation. Anchor offsets now reserve space for both navigation bars; real
Skills-link clicks confirm unobscured headings at 320 and 1440px. All 81 tests,
lint, types, production build, six desktop/mobile production smoke cases and the
focused authenticated builder regression passed. Collapse, preserved edits,
shared scrolling, document controls, 320/768/1440/1920 reflow and PDF still passed.
Temporary test identities were removed. The supplied JSX remains unchanged.
AI writing remains an explicitly labeled demo; no provider was connected.

Notes collapse and shared scrolling delivered — 29 October. The document
workspace has a keyboard-accessible Hide notes / Show notes control. Collapsing
keeps notes and document edits mounted, removes hidden fields from focus, and
gives the centered preview the available width. Notes, controls and preview now
use the document's shared page scroll; nested panel/preview scrolling is removed.
Section navigation and anchors respect the application header. Focused browser
checks passed real wheel scrolling over both columns, disclosure with mouse and
keyboard, preserved drafts, 320/768/1440/1920 layouts, existing editing and PDF.
Lint and production build passed; collapsed desktop/mobile screenshots were
reviewed. Temporary accounts were removed. Supplied JSX remains unchanged.

Builder theme and preview refinement delivered — 29 October. The notes panel,
toolbar, editing hint and draft notice now use CareerForge's shared palette;
workspace buttons remain chartreuse when document colors or light/dark mode change.
The portfolio preview has symmetric gutters and a centered, fluid 1120px maximum
width. Document themes and CV print layout remain independent. Focused development
browser checks passed theme isolation, centered bounds and reflow at 320/768/1440/
1920px, existing editing/navigation, photo controls and PDF output. Lint and
production build passed; desktop/mobile screenshots were reviewed. Temporary test
accounts were removed. The supplied JSX remains byte-for-byte unchanged.

M6 unified builder integration delivered — 29 October. The owner supplied an
updated component and requested one CV & Portfolio navigation entry inside the
project. `/documents` is the canonical AppShell destination; `/cv` and `/portfolio`
redirect there. Saved-profile CV and publication remain contextual tools at
`/cv/saved` and `/portfolio/publication`, selected under the merged entry. The
latest pasted JSX is preserved unchanged, including its own tabs and added
education/language/contact controls. Local editing and demo generation remain
separate from assessed account facts and reviewed publication. The apparent
missing workspace was a project move to `C:/Users/user/Desktop/CareerForge/CareerForge`;
the complete source and Git history were found there. Contract:
[DOCUMENT_BUILDER_DESIGN.md](DOCUMENT_BUILDER_DESIGN.md).
Verification: the supplied JSX hash matches the pasted source exactly. All 81
unit/render tests, lint, TypeScript and production build passed. Focused and full
development temporary-account suites passed unified desktop/mobile navigation,
aliases, nested-tool active state, education/language/contact/photo editing,
new-skill visibility, themes, original print CTA, one-page PDF and 320/768/1440
reflow. The complete suite also passed saved CV, timed assessments, reviewed
publication/privacy/conflict/revocation, learning, profile, tracker, password and
two-user isolation checks. Accounts were deleted and test publications revoked.
Desktop/mobile screenshots and the one-page PDF were reviewed. Scoped integration
CSS handles shell space, photo frame, narrow cards, toolbar wrapping and print
layout without changing the supplied file. All six desktop/mobile production
smoke cases passed, including guest protection for the canonical and legacy
routes. Initial discovery skipped cloud-placeholder test files left by the move;
making existing test files fully local without content changes restored all six
cases.
No real AI, builder-draft persistence, new claim verification or deployment.

Root hydration compatibility fix — 29 October. The owner's console reported a
changing browser-side `data-mbtss-nonce` on `<html>`. The attribute is absent
from server HTML and application code. A document-start browser fixture reproduced
the same warning before the fix. Root-only hydration tolerance accepts external
attributes without changing the injected value or suppressing body/app diagnostics.
The supplied portfolio component remains unchanged. The post-fix browser
regression passed: the injected root nonce remains without a hydration warning,
the login form hydrates/submits to a local mock, and an injected body attribute
still produces its expected diagnostic. Run `npm run test:hydration` with the
development server running; the body warning is an intentional negative control.
Full lint, targeted final-file lint, TypeScript and production build passed.
No Auth/database calls, dependencies, schema changes or deployment were needed.

M6 supplied-component replacement delivered — 29 October. The owner explicitly
requires the exact supplied `PortfolioBuilder.jsx`, superseding the earlier visual
adaptation. Both `/cv` and `/portfolio` now mount the unchanged component and use
its own Web portfolio/CV tabs. A surrounding bar labels its fictional sample and
tab-local edits; real AI generation is not connected. Account-backed tools remain
at `/cv/saved` and `/portfolio/publication`; public snapshots and evidence rules
remain separate from sample edits. The already-applied additive development
appearance migration is retained without implying prototype persistence.
Contract: [DOCUMENT_BUILDER_DESIGN.md](DOCUMENT_BUILDER_DESIGN.md).
Verification: source SHA-256 matches the original supplied file; all 81 unit/render
tests, full lint, TypeScript and production build passed. Focused development
checks passed the original editing/tab/style/accent/mode/photo controls, real
501 demo fallback, account-source isolation, 320/1440 reflow and PDF output.
Saved-profile CV, timed assessments and portfolio consent/publication/privacy,
conflict/recovery and revocation regressions passed. Screenshot review exposed
global avatar styles flattening the photo frame; scoped integration resets and
a 4:5 frame regression check passed. Mobile toolbar overflow was fixed outside
the unchanged source. Temporary test users were removed and test publications
revoked. The earlier appearance migration trial/applied-development checks passed;
the additive migration, Prisma and API compatibility are retained together.
All six desktop/mobile production smoke cases passed, including the new private
subroutes. Two initial development guest smoke cases hit navigation/time limits;
the production suite passed without those development compilation delays.
No real AI, builder-draft persistence, new applicant verification,
production migration or deployment is claimed.

M6/R1 portfolio slice delivered — 28 October. Re-read the actual report's
FR-6.4/6.5, UC-5, Portfolio data model/API and M6 acceptance. Added profile-derived
private previews, two templates, persisted section choices and explicitly approved
public snapshots with revocation. Private edits do not silently modify published
facts; source tokens and revisions reject unreviewed/stale changes. Contract and
boundaries: [PORTFOLIO.md](PORTFOLIO.md). Experience/certification/contact records
and CV analysis/versioning remain; no full-M6 completion claim.

Verification: all 76 unit/render tests, lint, types and production build passed.
Migration plus ownership/publication verifier passed in a rollback trial; the
additive development migration, Prisma generation and applied-schema verifier then
passed. Focused and full temporary-account browser suites passed, including
templates/save/reload, consent-gated publication, selected-field privacy,
source/revision/failure recovery, 320/768/1440 layouts, public 404 after unpublish,
and existing timed assessment/CV/PDF/profile/learning/tracker/password/isolation
flows. Test publications revoked and accounts deleted; transaction tests rolled
back. Screenshots reviewed. Browser testing exposed the ignored root proxy;
moving it beside `src/app` activates session refresh/no-store and the public 404
guard before streaming. Initial 200-for-not-found failure is resolved. Public
requests have bounded timeouts. All four final desktop/mobile public-entry and
guest-guard smoke cases passed with the corrected proxy. No AI, real-person publication, production
migration, deployment or latest remote CI verification.

R1 core lifecycle delivered — 28 October: server-created timed skill-check
sessions, stable resume/deadline, DB-enforced expiry, idempotent grading and
10-minute standard/100-minute extended time. Legacy direct untimed grading is
revoked; historical passes remain. Active attempts continue while browsing the
list, with explicit end/discard behavior and recovery for uncertain submissions.
Contract/evidence: [TIMED_SKILL_CHECKS.md](TIMED_SKILL_CHECKS.md).
All 67 tests, lint, types, production build, migration trial, applied development
DB policy/grading verifier and Prisma generation passed. Full development live
regressions passed; focused timer/list/extended-time UI fixture also passed.
Temporary accounts deleted; transaction tests rolled back. Initial stale dev
module export was isolated and resolved by restart; no diagnostics remain.
No production migration, AI, email, deployment or remote CI. R1 remains partial
for stronger evidence/practical assessments and degree/language validation.
The prior learning/assessment-hardening milestone is local commit `947b1b5`.

28 October implementation batch: delivered P3.1/R1 assessment lifecycle
hardening and an R3 learning pilot. Starting/cancelling/completing checks preserves
keyboard context; answered drafts ask before discard/navigation and remain on
failure. Saved grading is schema-validated before success. Uncertain request
outcomes offer recorded-result verification rather than claiming no write occurred.
Transport/provider auth outages now return 503 instead of invalid-password 401.

Learning roadmap now uses authenticated saved-profile/catalog gaps for original
exercises, review criteria and verified roadmap.sh links. Targets are explicit
and preserved in the URL; role details link directly to their plan. Empty, covered,
missing-skill, unavailable and invalid-target states are explicit. The registry
marks M5 as Pilot; nine planned/stretch destinations remain. Details and remaining
boundaries: [LEARNING_ROADMAP.md](LEARNING_ROADMAP.md) and
[assessment lifecycle](PUBLIC_ENTRY_AND_SKILL_CHECKS.md).

Verification: 61 unit/render tests, lint, TypeScript and production build passed.
Four desktop/mobile public-entry and guest-guard cases passed. Authenticated
development checks passed new assessment failure/focus/draft cases, exact learning
gaps and links, URL reload/invalid targets, no-store/noindex, 320/768/1440 reflow,
planned navigation, and existing profile/CV/PDF/tracker/password/isolation flows.
Desktop/320px learning screenshots reviewed. The final role-link integration
and the entire final authenticated suite passed; temporary identities were deleted.
The final review also covered prototype-like unknown skill names with regression
checks; all 61 tests passed.

Initial live login failed when the sandboxed server could not reach Auth; the
network-enabled server passed. One public mobile run was interrupted by that
restart; all four passed on rerun. The new error assertion initially also matched
Next's route announcer; scoped assertions passed. Temporary identities were removed
after each completed run. No AI, schema change, live vacancies, completion tracking,
deployment or remote CI is claimed. P3.1/R1 remain partial; timed assessments,
issuer verification and persisted learning plans are still open.

**Done** means implemented with recorded checks. **Partial** means usable but
with the stated gap. **Open** means work remains. **Deferred** means recorded
future scope, outside the current release. P2.3 onboarding is complete. P2.1/P2.2 recovery interfaces are implemented;
real inbox journeys and remaining session cases require verification.

| ID | Capability | Status | Evidence and remaining boundary |
| --- | --- | --- | --- |
| D01 | npm/Next.js/TypeScript foundation | Done | Existing app, lockfile, lint/types/tests/build scripts; no monorepo conversion needed. |
| D02 | CI definition | Partial | `.github/workflows/ci.yml` defines generation, lint, types, unit tests, build and six offline desktop/mobile production smoke cases. Local smoke passed; latest commits need pushing and exact remote CI verification. |
| D03 | Development database connectivity | Done | Supabase Auth settings and SQL connection verified previously; direct hostname failed, session-pooler connection worked. Environment health is not guaranteed permanently. |
| D04 | Profile migrations and ownership | Done | Transaction/checksum migration runner, profile trigger, RLS, restricted writable columns, rollback-based two-user tests. |
| D05 | Registration/login/logout | Partial | SSR HttpOnly sessions, origin validation, safe API errors, private account screen. Real signup/reset email delivery and callback require owner verification; recovery/resend routes are implemented. |
| D06 | Private profile editing | Done | Validated profile summaries/skills, save/reload, error recovery and cross-user isolation tested. This is not full normalized experience/education CRUD. |
| D07 | Account-aware workspace | Done | Server verifies session and reads owner profile; dashboard, skill ranking and role gaps use saved data. `/profile` leads signed-in users to `/account`; read failures do not substitute demo data. |
| D08 | Jobs and transparent matching | Partial | Live listings (Himalayas, Workable, Greenhouse) plus six labeled fictional roles; region/live-demo/work-mode/saved filters, paging, attributed apply links, freshness/expiry and transparent skill gaps. See [LIVE_JOBS.md](LIVE_JOBS.md). Scheduled refresh, hosted ingestion and catalog administration remain. |
| D09 | Saved roles and manual tracker | Done | Signed-in save/remove/status updates persist in Supabase across sessions/devices with revision conflicts and recovery. Guest tracker stays local; older account-local saves remain unimported. |
| D10 | Public entry and guest access | Done | Public homepage with sign-in/registration; direct private feature URLs require login. Prior editable guest demo is superseded by owner's 23 October instruction. No local demo state grants account access. |
| D11 | Shared responsive design | Done | Graphite/chartreuse system, branded SVGs, sidebar collapse preference, mobile drawer, private profile identity and dark auth forms. Further release audit remains required. |
| D12 | Motion hero | Done | Enhanced original local film with aurora ribbons, orbital trails, forge pulses and sparks; continuous playback while scrolling, hidden-tab pause, playback control, reduced-motion/save-data and poster fallback. |
| D13 | Automated verification | Partial | 76 local tests; public-entry/auth/recovery/film/accessibility coverage; real skill/session/portfolio grading/RLS and authenticated CV/portfolio/tracker/dialog checks. Historical demo cases are superseded by homepage-only guest access. No comprehensive production or physical-device validation. |
| D14 | Hosting and release operations | Open | No verified hosted release, production environment, recovery drill or remote CI result for the latest work. |

Source map: UI in `src/components/`; static jobs/matching in
`src/lib/demo-workspace.ts`; account validation/handlers in `src/lib/account/`;
SSR clients in `src/lib/supabase/`; pages/API in `src/app/`; SQL in
`supabase/migrations/`; DB/browser scripts in `scripts/`; browser tests in
`tests/e2e/`. Prisma's direct connection does not inherit user RLS: account
data access uses the authenticated Supabase client.

## Ordered implementation queue

### Owner requirements update — 28 October 2026

The owner's standing engineering/architecture/UX instructions and additional
product requirements are preserved in
[the helper requirements record](../helper/OWNER_WORKING_STANDARDS_AND_REQUIREMENTS.md).
They supersede historical helper restrictions on one task per session and pnpm.
Continue coherent useful increments autonomously, verifying and committing stable
milestones. Existing release evidence and external authorization boundaries remain.

The following scoped requirements extend the full-product backlog. They do not
mark the current release or planned destinations complete:

| ID | Status | Requirement / acceptance reference | Dependencies and next action |
| --- | --- | --- | --- |
| R1 | Partial: timed checks and portfolio snapshots implemented | Source-grounded portfolio with claim-specific validation, reviewed timed skill assessments, degree evidence and scoped language assessment; helper R1 | React/SQL lifecycle and profile-derived portfolio templates/publication work. Practical tasks, bank review, normalized claim/evidence records and degree/language validation remain; no proof of identity/mastery. |
| R2 | Partial: live ingestion delivered locally | Real jobs through free permitted APIs or permitted public HTTP/HTML ingestion; helper R2 | Himalayas (free key), Workable and Greenhouse public boards ingested through bounded server-side adapters with dedupe, freshness/expiry and per-source failure isolation; 177 real listings in development after excluding roles not open to Lebanon; inferred experience levels and removed-job rechecks. Scheduled refresh, hosted-preview migration/ingestion and more Lebanon employer boards remain. [LIVE_JOBS.md](LIVE_JOBS.md). |
| R3 | Partial: learning pilot delivered | Concrete roadmap.sh-linked gap suggestions and tangible exercises; helper R3 | Saved-profile/catalog gaps now produce original tasks, review criteria and source links. Target remains in URL. Persisted targets/progress and adaptive schedules remain open; no imported content or partnership. |
| R4 | Open | Trainer agreements, workshops and verifiable scoped certificates; helper R4 | Establish trainer/admin permissions and completion evidence before issuing certificates; support minimal verification, revocation and privacy. No trainer contacted or agreement executed. |

Near-term: continue normalized profile/evidence foundations and permitted live
job integration, retaining core release checks. Inbox/hosting blockers do not
prevent implementation. These records define scope, not a production-readiness
claim or authorization for paid integrations/publication.

Complete one coherent item at a time. Dependencies below describe the order;
independent owner email checks can run alongside implementation. Review scope
again before each phase, rather than implementing the whole future backlog.

### P1 - Persist the current tracker

**P1.1 - Define the data contract. Done.**

Contract: [TRACKER_CONTRACT.md](TRACKER_CONTRACT.md). Stable catalog IDs,
owner-only storage, revision-based conflicts, idempotent save, API/UI behavior
and verification criteria are defined. Documentation consistency checked.

- Decide stable catalog identifiers before storing references. Keep existing
  fictional role IDs stable; use a small seeded `job_postings` catalog with
  database-enforced references for saved roles, not arbitrary client job data.
- Define owner-only tracker rows: user, job, manual status, creation/update
  timestamps; unique user/job pair. Preserve current labels: Saved, Applied,
  Interview, Offer, Rejected. These labels never prove submission occurred.
- Define allowed status edits and removal explicitly; defer the agent's
  richer lifecycle. Specify repeat-save/idempotency and concurrent-update
  behavior so retries cannot duplicate or silently regress entries.
- Preserve guest storage. Do not silently import local account/guest entries;
  offer a deliberate one-time import only if needed, validated against catalog.

Acceptance: migration, API/UI contracts and edge cases are written down before
implementation; no sample profile is inserted and no existing job ID breaks.

**P1.2 - Add tables, constraints, seed and RLS. Done.**

Implemented in `202610220002_job_tracker.sql`, with Prisma mappings and
`verify-tracker-rls.mjs` called by `npm.cmd run test:rls`. Applied to development;
repeat migration skipped both recorded files. Ownership/constraint checks passed
and rolled back; no temporary users or tracker rows retained.

Add an additive checksum-tracked migration and update Prisma mappings. Catalog
reads expose the intended active fictional jobs; students cannot write catalog
rows. Tracker reads/writes require the verified owner; user/role fields cannot
be reassigned. Seed idempotently. Preserve tracker history if a role becomes
inactive. Extend two-user/anonymous/direct-write RLS tests. Apply reviewed SQL
to development only; never edit applied migrations or reset shared data.

Acceptance: constraints reject unknown jobs/statuses/duplicates; both users are
isolated for every operation; repeated migration/seed runs preserve data.

**P1.3 - Add APIs and connect the UI. Done.**

Authenticated jobs/applications routes, revision-conditional writes, account UI
integration, pending controls, refresh/error/conflict recovery and route loading
are implemented. Cross-browser/phone persistence, two-user isolation, duplicate
saves, failed writes/refresh recovery and removal passed live development tests.

Authenticated list/save/remove/status endpoints use existing validation,
same-origin mutation checks, no-store responses and safe errors. Derive owner
from the session. Use server tracker data on dashboard/jobs/applications;
retain the local guest flow. Show loading/pending/error/retry states. Failed
writes must not show success, lose the last saved state or duplicate entries.

Acceptance: save -> reload -> change status -> second browser/device -> remove
works; counts and saved-only filters agree; rapid clicks, network failure,
expired sessions, unknown roles and cross-user injection are covered.

### P2 - Complete account journeys

**P2.1 - Real confirmation and session recovery. Partial.**

Callback review delivered: classify provider expiry query errors and reject
ambiguous/oversized PKCE inputs before exchange. All 29 local tests, four
desktop/mobile recovery cases, lint, TypeScript and production build passed.
Tests send no real email; the owner checklist is in ACCOUNT_RECOVERY.md.
Public Auth settings responded
200: email enabled, signup enabled, confirmation required. This public endpoint
does not establish redirect allowlists, SMTP configuration or inbox delivery.

Implemented safe confirmation resend with local/provider cooldown, login error
distinctions, callback recovery messages and isolated PKCE flow forwarding.
See [ACCOUNT_RECOVERY.md](ACCOUNT_RECOVERY.md). Actual fresh signup -> inbox ->
callback, resend delivery, allowlists and full expiry/back/account-switch cases
still need owner/environment verification.

Owner checks signup using their own email and browser; verify delivery, allowed
local/phone/hosted callback URLs, expired/reused confirmation links and useful
recovery messages. No automated signup mail. Add safe confirmation resend with
cooldown/provider limit handling. Verify expiry/refresh, back navigation,
logout and account switching do not display another user's cached UI/data.

Acceptance: fresh signup -> confirmation -> private profile works; failed
confirmation and expired sessions offer a working recovery path.

**P2.2 - Password recovery. Partial.**

Forgot/reset routes, verified-owner password updates, fixed recovery redirects,
password confirmation and safe errors are implemented. Real password changes
and old/new password login behavior were tested with temporary accounts.
Email delivery and actual emailed recovery callback remain owner checks; UI
email tests are mocked and must not be treated as delivery verification.

Implement forgot/reset password, validated callback/session flow, expired-link
handling, accessible form states and generic responses. Respect provider rate
limits; do not reveal whether an email has an account. Test successful reset
and denial of unauthorized password changes.

**P2.3 - Coherent onboarding and account navigation. Done.**

Implemented saved-profile setup guidance, field anchors, save-to-matches action,
empty-skill guidance and one signed-in profile navigation entry. Unsaved edits
are labeled and protected for same-tab links/sign-out and native beforeunload
where supported. Browser Back limitations are explicit. Details:
[PROFILE_ONBOARDING.md](PROFILE_ONBOARDING.md).

Keep `/profile` compatibility but make the signed-in destination and current
navigation state clear. Guide an empty account to useful skills and a project;
offer a path from save confirmation to updated matches. Define unsaved-edit
behavior. Check duplicate account/profile destinations before adding screens.

Acceptance: a new user can complete the core flow without instructions;
blank accounts never inherit Alex Morgan's data or guest tracker entries.

### P3 - Polish the complete experience

**P3.1 - Interaction and accessibility audit. Partial. Depends on P1/P2 flows.**

First pass fixes form focus outlines, small job/notification targets, skip-target
focus, role-dialog initial/return focus and live filter counts. Narrow public
route checks and keyboard/dialog cases are covered by browser tests. Remaining
complex-background/non-text contrast, screen-reader, actual zoom, additional private-state and physical-device checks
are tracked in [ACCESSIBILITY_REVIEW.md](ACCESSIBILITY_REVIEW.md).

Review every route and state using the quality matrix below. Fix observed
problems first. Include keyboard-only operation, drawer/dialog focus restoration,
screen-reader names/status messages, visible focus, text contrast, 200% zoom,
touch targets and reduced motion. Target WCAG 2.2 AA; do not claim compliance
without an actual audit. Verify a physical phone in addition to emulation.

**P3.2 - Visual refinement and performance. Open.**

Local production performance baseline recorded in
[PERFORMANCE_BASELINE.md](PERFORMANCE_BASELINE.md), with a repeatable
`npm.cmd run audit:performance` command. Five anonymous mobile lab scenarios
returned 200 without uncaught page errors: observed LCP 0.656–1.732s and windowed
CLS 0. Reduced-motion overview fetched no video (200 KB versus 1,488 KB normal).
These are single local samples, not hosted/field results; INP and authenticated
performance remain unmeasured. No speculative rendering/video changes were made.
Lint, TypeScript, script syntax and whitespace checks passed; the measured
production build passed in the preceding increment. P3.2 remains open for the
wider visual audit and hosted performance work.

Missing-page increment implemented: branded recovery page with overview and
opportunity links. Desktop browser verification passed for direct 404 status,
noindex, visible keyboard focus, both recovery destinations and 320px reflow.
The narrow screenshot was reviewed. Both desktop and phone browser cases passed,
as did lint, TypeScript and production build. No backend changes or new
dependencies. This does not complete the wider P3.2 performance/visual audit.

Keep the GitHub-inspired navigation clarity, restrained spacing, and coherent
CareerForge identity. Standardize semantic color/type/spacing/component tokens
where they eliminate real inconsistency. Review forms/cards/dialogs, long names,
many skills and empty states. Avoid another stack of CSS overrides.

Measure hosted performance before optimizing. Targets: LCP <=2.5s, INP <=200ms,
CLS <=0.1 at the 75th percentile when sufficient field data exists. Before
launch use documented mobile lab conditions as a proxy, not claimed field data.
Inspect hero loading, slow networks, layout stability and unnecessary JS/API
requests; preserve poster-only reduced-motion/save-data behavior.

Acceptance: reviewed desktop/mobile screenshots of all critical states, no
unintended horizontal overflow, no clipped actions, legible content and a
recorded performance baseline with any exceptions explained.

### P4 - Release reliability and hosted demo

**P4.1 - Security, privacy and operational readiness. Open.**

Headers/diagnostics increment delivered: baseline anti-framing, MIME/referrer
and permission headers; narrowly scoped CSP without untested script restrictions.
Disable public production database probes before any privileged query while
preserving local diagnostics and the lightweight public application health route.
Verified production headers, video playback/pause, login hydration and no-query
denial regressions. Lint, TypeScript, 45 tests and production build passed; Edge
reported no observed CSP violations or uncaught errors in those two page flows.
Production database diagnostics return 404, lightweight app health remains 200.
Strict script CSP, HSTS/HTTPS deployment verification and other release gates
remain open. No emails, account writes, new services or dependencies.

Private-write controls delivered: process-local budgets keyed to server-verified
user IDs, profile 30/minute and tracker mutations 60/minute. Validate first, deny
before storage writes, preserve read access and existing ownership/CAS rules.
Verified no writes on 429, Retry-After/no-store, independent users/scopes,
and normal request regressions. Lint, TypeScript, 43 tests and production build
passed. Live DB/UI checks were not rerun for this increment. Distributed controls remain
a deployment gate; no additional service or migration is required for this pass.

Supplementary abuse-control increment delivered: process-local per-email login
(10/10 minutes) and registration (3/hour) budgets; existing recovery cooldown
now rejects new keys at capacity without evicting active protection. Limited
requests return no-store 429/Retry-After before provider calls; logout remains
available. Lint, TypeScript, 40 local tests and production build passed. No real
auth attempts/mail sent. Distributed/edge controls and private-write limits
remain required; process-local limits reset on restart and differ per instance.
See SECURITY_REVIEW.md for capacity and denial-of-service limitations.

Bounded-body increment delivered: shared streaming JSON reader for credential,
recovery, profile and tracker payloads enforces byte limits without Content-Length,
cancels early on overflow and rejects invalid/truncated input safely. Existing
schema validation and normal operations are preserved. Auth/recovery/tracker:
2 KiB; profile: 32 KiB for Unicode/escaped maximum-length fields. Lint, TypeScript,
36 local tests and production build passed. Real HTTP chunked oversized requests
to all five credential/recovery endpoints returned safe no-store 400 errors.
No mail sent or account writes performed. Distributed rate/slow-body controls
remain open; this increment only bounds application JSON buffering.

Trusted-origin increment delivered: production authentication requires a
server-only HTTPS `APP_ORIGIN`; callback/email destinations cannot be selected by
Host or forwarded headers. Reject unknown hosts before code exchange or mutation
authorization; unconfigured localhost/LAN development behavior is preserved.
Lint, TypeScript, 31 local tests and production build passed. Production HTTP
smoke verified forged-host rejection, fixed HTTPS callback destination despite
forwarded-header spoofing, foreign mutation 403 and trusted anonymous mutation
401. No mail sent. Set `APP_ORIGIN` and the corresponding Supabase redirect URL
before production auth use; no real deployment configuration was changed.

First focused review delivered; evidence and remaining gates are in
[SECURITY_REVIEW.md](SECURITY_REVIEW.md). Foreign browser mutations without Origin
are denied using Fetch Metadata, and the proxy applies no-store after session
refresh on account-aware pages/API/callbacks. Lint, TypeScript, 30 local tests and
production build passed. Production HTTP smoke verified no-store on six pages
and profile API, anonymous 401, foreign mutations 403 and preserved media caching.
Production dependency audit reported zero advisories. Owner-scoped providers/RLS
migrations were inspected; live DB isolation was not rerun. Host trust, distributed
abuse controls, headers/CSP and operational/privacy gates remain open.

- Review owner access, admin privileges, origin/callback host validation,
  redirects, session cookie/cache behavior, input bounds and dependency risks.
- Add abuse controls appropriate to exposed auth/mutation routes; provider
  rate-limit handling alone is not application-wide rate limiting.
- Add error visibility with redaction: never log passwords, tokens, raw private
  profiles or future CV contents. Review headers/CSP against video/auth needs.
- Separate development/production secrets and databases; validate configuration
  clearly while preserving the deliberately offline guest demo.
- Define data retention, user export/deletion, support contact and accurate
  privacy/demo wording before a wider public launch. Verify deletion cascades.
- Document migration application, backups/restore, deploy rollback and a failed
  migration recovery path. Do not assume a provider plan includes every backup.

**P4.2 - Reproducible checks and CI. Open.**

Remote run `39798862922` for pushed `e9594b9` passed install/generation/lint/types/
unit/build and four browser cases; two navigation cases failed because truly
offline auth shows the account-unavailable state, not a direct login redirect.
Correction locally verified: explicitly assert that offline state and its working
sign-in link, while preserving configured-suite redirect expectations. Rebuild
locally with public Supabase values empty before rerunning the production smoke.
All six corrected cases passed on that fresh offline build, as did lint,
TypeScript and production build. GitHub run
[39800105467](https://github.com/hussein-hayek-mu/CareerForge/actions/runs/39800105467)
completed successfully for pushed commit `2fabbd5`, verifying the corrected Linux
workflow. P4.2 still includes fresh-setup/live-test lifecycle work; this does not
complete production deployment or the remaining P4.1 gates.

Offline smoke increment delivered: run existing guest workspace, navigation and
404 cases against a dedicated production server on port 3200, desktop and mobile.
Build/run with public Supabase configuration empty in CI; never reuse the owner's
development server. Keep failures visible (no retries), retain failure artifacts
seven days, and install only Chromium. All six local Windows Edge cases, lint,
TypeScript and whitespace checks passed against the preceding verified production
build. No new app code/dependencies, live emails or database writes. Details:
[CI_VERIFICATION.md](CI_VERIFICATION.md). Remote CI is not
verified until the exact commit is pushed and its workflow result inspected.

Push verified commits when authorized and inspect the actual CI result. Add
offline desktop/mobile browser smoke coverage to CI without production secrets.
Use isolated development/staging credentials for gated database checks; never
run temporary-user live tests on production. Improve slow Edge shutdown and
ensure test-account cleanup still runs when browsers fail or hang.

Acceptance: fresh checkout/setup works; remote checks pass for the release
commit; no abandoned test identities, secrets or debug artifacts.

**P4.3 - Deploy and demonstrate. Open. Depends on release gates.**

Preparation delivered: explicit Vercel build command generates Prisma and runs
a redacted offline configuration preflight before Next build. No migrations run
automatically. Prepare exact-origin/callback setup and rollback/smoke instructions;
actual deployment, credential validity and hosted flows require separate evidence.
Lint, TypeScript and 48 tests passed; the complete guarded deployment build passed
using synthetic configuration. Local preflight correctly reports missing
APP_ORIGIN without exposing values. An initial invocation could not resolve npm
as a project module; invoking installed npm completed the check. Runbook:
[DEPLOYMENT.md](DEPLOYMENT.md). No hosting action, migration or real AI call.

Prepare hosting/environment/callback configuration, reviewed production
migrations and fictional seeds, HTTPS and smoke-test instructions. Deploy when
authorized; verify signup/profile/matches/tracker/isolation on the hosted build
and phone. Record release commit, migration versions, known limitations and
rollback procedure. Prepare a short professor demo and acceptance checklist.
Tag a release only after the corresponding gate passes.

## Quality matrix and release gate

| Surface | Required scenarios before release |
| --- | --- |
| Overview | Guest, blank account, populated account, correct completion/counts, profile read failure, video fallback. |
| Profile/account | Validation, save/reload, unsaved changes, failed save retains edits, long content, logout/account switch. |
| Opportunities/detail | Search/mode/saved filters, no results, missing/empty skills, transparent score, dialog keyboard use, inactive role. |
| Applications | Empty/populated tracker, every status, repeat save, remove, refresh, second device, failed/conflicting update. |
| Auth | Signup confirmation, bad credentials, limits, expiry, reset, callback errors, private-route denial. |
| Navigation | Desktop expanded/collapsed, short viewport, mobile drawer, selected state, keyboard and focus. |
| Data | Anonymous and two-user denial for every table/API, forbidden owner/role changes, safe seed/migration reruns. |
| Devices | Narrow 360px phone, common phone/tablet/desktop, zoom, long text, physical phone, slow network and save-data. |

Release checklist (all open until a release-specific check is recorded):

- [ ] Real owner signup/confirmation and password recovery verified.
- [ ] Profile and tracker persist across reloads and devices with ownership tests.
- [ ] Fictional catalog reproducibly seeded; no misleading vacancy/verification claims.
- [ ] Core flows pass on desktop and phone; no unresolved critical/major defects.
- [ ] Accessibility and performance reviews recorded, with limitations explicit.
- [ ] CI green for exact release commit; database checks pass in isolated environment.
- [ ] Production config, HTTPS, privacy/support information and error visibility checked.
- [ ] Migration/backup/restore/rollback procedures reviewed and exercised appropriately.
- [ ] Hosted smoke test, demo script and release notes match shipped behavior.

## Full-product traceability: deferred, not forgotten

These requirements remain tracked from the helper plan and chat summary. Each
needs a separate implementation contract and evidence before becoming active.
References below map all original phases, not claims that their tasks are done.

| Future area | Helper reference | Remaining scope and prerequisites |
| --- | --- | --- |
| Architecture/environment | Phase 0 | Optional local Supabase setup, centralized environment validation; monorepo only if shared code/native work justifies migration. Current npm CI/Prisma foundation retained. |
| Rich profile/onboarding | Phase 1 | Normalized education, experience, projects, certifications, links, preferences and skill taxonomy/proficiency; owner CRUD/RLS; onboarding. Agent settings/audit belong with the agent phase. Preserve existing summaries through migration. |
| Deterministic domain core | Phase 2 | Versioned career/job/CV scores and factor breakdowns, partial/severity gaps, degree progress, eligibility/limits/exclusions, duplicate detection, routing and grounding. Current skill-percentage matcher is only a subset. |
| AI provider infrastructure | Phase 3 | Server-only provider interface, fixture fake, structured validation, bounded retry/timeout, versioned prompts/cache, quotas/budget and evaluation. Reconfirm provider choice/prices later; no paid calls now. |
| Career analysis | Phase 4 / M2 | Seeded careers/requirements, deterministic matches, grounded explanations, gap persistence, stale-profile invalidation and UI. Requires richer taxonomy/core. |
| Academic planner | Phase 5 / M3 | Degrees/courses/user-course records, course-skill links, progress/retakes and recommendations traceable to gaps; APIs/RLS/UI. |
| Expanded job management | Phase 6 / M4 | Admin catalog CRUD/audit, richer filters/requirements, expiry handling and dataset-labeled market statistics. P1 supplies a minimal catalog, not this full module. |
| Live job discovery | Chat summary | Authorized feeds/search integration, source links/terms, freshness, deduplication, geography/preferences and cost limits. Listing access never implies submission permission. |
| Learning/projects | Phase 7 / M5 | Gap-based roadmaps, priorities/time allocation/progress, course/project recommendations with traceable skills, persistence/UI; optional grounded AI descriptions. |
| CV and portfolio | Phase 8 / M6 | Private PDF/DOCX upload/parsing, limits/storage policies/signed URLs, versioning, deterministic analysis, truthful feedback, editable portfolio with explicit publication/visibility. |
| Assisted/automatic applications | Phase 9 / M7 | Application/event/attempt records, mock ATS first, eligibility and live consent, grounded tailored CV/letter, sensitive-field review, tier routing, idempotency, no blind retries, review queue, outcomes, orchestrator/limits/scheduler and approval UI. Unsupported sites remain manual. Current manual tracker is only a subset. |
| Administration | Phase 10 | Role-enforced taxonomy/source/job management, analytics/audit and web UI; student denial at API and database levels. |
| Native mobile | Phase 11 | Expo, secure sessions, stable API-backed feature screens, document picker, optional push/offline reads. Responsive web comes first. |
| Advanced hardening | Phase 12 | Full failure/consent/duplicate matrix, AI grounding evaluations in CI, redacted observability, measured load and API abuse/security review. MVP hardening starts in P4, not after AI. |
| Full-product deployment | Phase 13 | Production environments/migrations, supported integrations/mock ATS, report acceptance and release checklist. MVP deployment is P4; the larger release has its own gate. |
| Claim assessment | Chat summary | Timed/practical tasks, rubrics, executable coding checks, evidence provenance, question/scoring evaluation, accessibility and appeals. Degrees need issuer/document evidence; timing/paste signals do not prove cheating or mastery. |
| Interview preparation | Chat summary | Practice questions, grounded coaching, appropriate evaluation and privacy; never imply employer decisions. |
| Workshops/certificates | Chat summary | Trainer/admin workflows, attendance/completion records and accurately scoped certificates; stronger verification needs an appropriate process. |

Do not assume the original report's acceptance sections were satisfied or
reviewed merely because the helper plan mentions them. Locate and review the
actual report before claiming report-wide coverage or committing to its fields.

## Work protocol: use on every task

1. Read this roadmap and applicable `AGENTS.md`; inspect the affected code and
   installed Next.js guides before framework changes. Check `git status` and
   preserve unrelated work. Read only relevant historical detail to save tokens.
2. Select one ID and mark it **In progress** with its scope/dependencies. Define
   observable acceptance criteria before editing. Settle schema/API behavior
   before UI integration; write a short decision note for material tradeoffs.
3. Implement the smallest complete useful increment. Reuse current dependencies,
   native visuals and deterministic fixtures. Avoid broad rewrites, speculative
   scaffolding, paid calls and repeated testing without a reason.
4. Verify changes against the criteria. Default code checks: `npm.cmd run lint`,
   `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run build`. Run relevant
   `test:e2e` scenarios for UI flows, `test:rls` for policies/schema, and
   `test:account:live` for account integration against development only.
   Generate Prisma after schema changes. For docs-only edits check links,
   consistency and `git diff --check`; do not rerun unrelated app tests.
5. Update this ledger in the same useful commit: status, evidence, remaining
   limitations and next task. Distinguish implemented, locally tested,
   remotely verified and deployed. Failed checks stay visible and unresolved.
6. Commit each useful increment with a message describing its benefit. Report
   commit ID, verification and limitations; state local/pushed/deployed precisely.
   Never assume a commit is pushed or a deployment is live.

For each item keep a short record:

```text
ID / status / owner:
Scope and dependencies:
Acceptance criteria:
Evidence (commands, scenarios, result):
Commit / pushed or local / deployment:
Known limitations and next task:
```

## Decision and blocker register

| Item | Current decision / resolution path |
| --- | --- |
| MVP architecture | npm single Next.js app; no separate backend or early native app. |
| Data boundary | Verified server session + Supabase RLS for private data; guest demo stays explicit. |
| Next implementation | P1 and P2.3 complete; verify remaining P2.1/P2.2 inbox/session cases and begin P3.1 accessibility/interaction audit independently. |
| Real email flow | Owner verification outstanding; no passwords requested in chat. |
| Database environment | Use working development connection; recheck direct-host availability only when needed. No secrets in documentation. |
| Remote release | Latest feature commits are local at this baseline; push/CI/hosting remain separate steps. |
| Professor's exact acceptance/deadline | Confirm before final scope/release sign-off; do not block independent core MVP work. |
| Design quality | Preserve coherent visual direction; measure accessibility/performance/usability rather than continually adding decoration. |
| Future services | Provider/source/region/assessment reviewer choices remain deferred; research current capabilities and terms when implementation is scheduled. |

## Recorded evidence baseline

At `6d63b9e`, lint, TypeScript, 15 local tests and production build passed.
Four targeted desktop/mobile demo/navigation cases passed; live tests verified
saved profile -> workspace -> matches, account isolation, profile routing,
phone layout, error recovery and logout. Temporary identities were removed.
Earlier increments recorded the film/auth browser scenarios and profile RLS
checks. These are historical local results, not a fresh full-suite run or proof
of hosted CI, physical-phone validation, email delivery or production readiness.

Owner-requested D12 enhancement: removed scroll-based pausing and regenerated
the original film with more layered motion effects (~1.3 MB video, ~25 KB
poster). Lint, types, 15 local tests and production build passed; eight motion
browser cases passed, then two desktop/mobile playback-and-screenshot cases
passed against the final asset. Desktop/mobile hero screenshots were reviewed.
The first local render stalled; software rendering and timer-driven frames
completed regeneration. No dependencies or paid services were added. This
presentation increment does not change the pending tracker-persistence work.

P1.1/P1.2: tracker contract committed as `03dcfd5`; additive jobs/tracker
migration applied to development with six unchanged fictional catalog IDs.
Lint, Prisma generation, typecheck, 15 local tests, production build and expanded
RLS checks passed. Migration rerun skipped recorded files. RLS tests covered
owner CRUD, both directions of isolation, catalog/column grants, defaults and
constraints, stale revisions, inactive history, restricted catalog deletion and
account-deletion cascade; the full test transaction rolled back. No UI/API
tracker persistence is claimed: P1.3 remains open. No paid services/dependencies.

P1.3 delivery: authenticated `/api/v1/jobs` and `/api/v1/applications`
list/save/status/remove routes now back the account workspace. Owner IDs are
server-derived, duplicate saves preserve status, revision conditions prevent
stale edits/deletes, and database errors are sanitized. Account pages load
server data; the client refreshes after writes and tab focus, supports explicit
refresh, blocks pending/uncertain edits and retains last confirmed data on
failures. Guests remain local; previous account-local keys are preserved without
automatic import. Inactive roles hidden by RLS return 404 without privileged
existence checks, documented in TRACKER_CONTRACT.md.

Verification: lint, types, 20 local tests and production build passed; four
desktop/mobile guest/navigation cases passed; live tests proved two independent
account sessions share tracker state, phone status persistence/reload/removal,
duplicate-save preservation, stale edit/delete conflicts, cross-user denial,
failed write/refresh recovery and anonymous denial after logout. Temporary
identities/profiles/tracker rows were removed. Desktop/mobile tracker screenshots
were inspected. Existing RLS checks were previously verified in P1.2; no schema
changes or paid services/dependencies in this increment. Real signup email,
physical-phone verification and remote CI/deployment remain unverified.

Account-access recovery increment: a read-only check of confirmation/sign-in
flags established that the existing development email was already confirmed.
No email addresses, passwords or tokens were printed or changed by diagnostics.
Added password reset/resend pages and APIs, safe callback routing/recovery,
local/provider cooldowns and hydration-safe POST auth forms. Details and
verification boundaries are in ACCOUNT_RECOVERY.md. Live temporary-account
tests verified password mismatch handling, actual password change, rejection
of the old password and login with the new one; temporary data was removed.
No test emails were sent. Actual owner inbox/callback success remains pending.

Recovery verification: lint, typecheck, 27 local tests and production build
passed. Four final desktop/mobile recovery cases passed after fixing a test
navigation race (the old login form shared the Email address label). Existing
authentication cases passed in the earlier run. Live profile/tracker/session
regressions and temporary-account password-change/new-login checks passed;
all temporary identities were removed. No email-delivery success is claimed.

P2.3 delivery: private profile setup now links introduction, skills and project
foundations to the corresponding inputs and reflects saved data only. Saving
exposes a matches action. Signed-in navigation has one direct My profile entry
with correct selected state; guest profile/account destinations stay separate.
Profile fields wait for hydration, disable during saves, and retain unsaved
edits on failure. Same-tab navigation/sign-out prompt before discarding drafts;
native unload protection is best effort and browser Back limits are documented.

Verification: lint, typecheck, 27 local tests and production build passed. Four
desktop/mobile guest/navigation cases passed. The real temporary-account test
passed blank setup/save states, private navigation, save CTA visibility, failed
save draft preservation and canceled unsaved navigation, alongside profile,
tracker, ownership, password-change and logout regressions. A decorative-arrow
link selector was corrected before the successful rerun. Temporary identities
were removed and desktop/mobile profile screenshots reviewed. No schema changes,
new dependencies or paid services. CV/portfolio/AI modules remain deferred.

P3.1 first-pass delivery: preserved keyboard form outlines, increased tracker
remove/bookmark/notification targets, enlarged compact coarse-pointer actions,
made main content focusable for skip/return focus, and announced filter counts.
Role dialogs now open after their named content mounts and return focus to
the original trigger or main content if removal deleted that trigger. The
initial browser reproduction measured a 36px tracker remove target; the
expanded tests also caught the dialog initial-focus timing issue.

Verification: lint, typecheck, 27 local tests and final production build
passed. Four final desktop/mobile accessibility cases passed, covering nine
public routes at 320/360/640 CSS-pixel widths, keyboard field/skip focus, dialog
opening/reopening/Escape, 44px removal targets and focus after trigger deletion.
The existing desktop/mobile navigation cases also passed in the earlier run.
No new dependencies, paid services or database changes. P3.1 remains partial;
actual zoom, contrast inventory, assistive technology, private-state layouts
and physical-phone checks remain in ACCESSIBILITY_REVIEW.md.

P3.1 second pass: fixed horizontal overflow from maximum-length profile skills
and identity metadata. Live temporary-account checks now cover 40 long skills
and maximum-length profile fields at 320/768/1440 CSS pixels, including clipped
identity/skill text. The fixture is restored and temporary identities removed.
A repeatable solid-background contrast sampler checked 151 public text/control/
placeholder instances with zero failures; complex surfaces are explicitly skipped.
Four desktop/mobile contrast regression cases, lint, TypeScript, 27 local tests,
production build and the live account suite passed. No new dependencies, paid
services or database changes. P3.1 stays partial pending the manual and complex
surface checks recorded in ACCESSIBILITY_REVIEW.md.
