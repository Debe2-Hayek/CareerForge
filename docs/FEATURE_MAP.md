# CareerForge feature and page map

29 October navigation update: CV and portfolio creation share one **CV & Portfolio**
entry at `/documents` inside the existing workspace. Legacy `/cv` and `/portfolio`
links redirect there. The saved-profile CV and reviewed publication tools remain
contextual destinations. This supersedes earlier separate-entry wording below.

28 October owner update: see
[standing standards and product contracts](../helper/OWNER_WORKING_STANDARDS_AND_REQUIREMENTS.md)
and roadmap R1–R4. Portfolio and Skill checks own evidence-aware presentation
and assessment; Profile owns claim/evidence records; Jobs owns live-source
ingestion; Learning roadmap owns concrete roadmap.sh-linked suggestions.
Workshops/certificates require trainer/admin workflows and do not yet have an
implemented destination. Existing page statuses below remain unchanged.

Updated 23 October 2026. This maps the actual software engineering report to
student-facing pages. A page's existence does **not** establish module completion.

## Report review and decisions

Reviewed the actual `helper/CareerForge_Software_Engineering_Report (7) (1).pdf`,
sections 3–5 (module scope, functional requirements, module acceptance criteria),
against the current routes and the previously reviewed architecture/security
sections. This is requirements traceability, not a claim of full report conformance.
The attached product design brief informs layout, hierarchy, spacing and states;
its generic logos, metrics, testimonials and trial claims are not product facts.

- M1–M7 and the Admin Dashboard are required by the report. M8/M9 are stretch.
- M5 has separate learning and project destinations. M6 now combines CV and portfolio
  creation while retaining separate CV analysis. M7 separates preparation, tracking and
  outcome insights. Buttons and internal pipeline services belong within those
  pages rather than multiplying top-level navigation entries.
- CV tailoring, cover letters, field mapping, eligibility, exclusions, limits,
  duplicate prevention and review/submission belong to the Application Agent.
  Earlier CV versions are at `/documents/versions`, opened from CV & Portfolio; degree progress belongs to Academic Planner;
  skill gaps belong to Career Analysis. These are remaining requirements, not
  implemented by the planned pages.
- The owner's newer instruction requires approval of each specific application
  and its contents before submission; this overrides older global auto-submit text.
- Admin tools remain separate from student navigation. `/admin` is reserved in
  this plan, **not implemented**. Before exposing it, enforce verified server-side
  admin roles and database permissions; hiding links is not authorization.
- Mock ATS is a required controlled integration for the report's M7 demonstration;
  no real submission integration is claimed. Expo remains the report's mobile stack.

## Page ownership

Every route below has its own `src/app/<route>/page.tsx` entry (root uses
`src/app/page.tsx`). New planned pages reuse `FeatureWorkspace` for server-auth
and `PlannedFeaturePage` for consistent scope disclosure. Their content and status
live in `src/lib/features.ts`; replace the page's planned view with its real
implementation when its acceptance criteria pass. Navigation and the directory
read the same registry. Shared UI is not duplicated between modules.

| Feature | Page | Report / scope | Current implementation and remaining work |
| --- | --- | --- | --- |
| Public homepage | `/` | Public experience | Supplied landing page and floating navbar for every visitor, including signed-in users. |
| Overview | `/dashboard` | Private workspace | Saved-account summary; server-verified sign-in required. |
| Profile | `/account` (`/profile` alias) | M1 / FR-1.1–1.9 | Private summaries and contextual education/work-history CRUD at `/account/history`, consumed by `/cv/saved`. Records are self-reported; projects, proficiency, certifications, goals and application preferences remain. See [history contract](PROFILE_HISTORY.md). |
| Career analysis | `/career-analysis` | M2 / FR-2.1–2.3, FR-4.3 | Pilot: all careers ranked against the profile, proof and roadmap progress; gaps ranked Critical, Important or Optional; how often current listings ask for each skill; optional AI coach limited to real gaps. See [CAREER_ANALYSIS.md](CAREER_ANALYSIS.md). |
| Skill checks | `/skill-checks` | Owner assessment extension | React/SQL basics pilot with server-enforced timing, extended-time mode, resume and idempotent grading; practical assessment, bank governance and stronger evidence remain. Passing is not proof of mastery. |
| Academic planner | `/academic-planner` | M3 / FR-3.1–3.3 | Available: courses, grades/semesters, credits, average and career-linked prioritization. See [ACADEMIC_PLANNER.md](ACADEMIC_PLANNER.md). |
| Find opportunities | `/jobs` | M4 / FR-4.1–4.5 | Live listings from Himalayas, Arbeitnow, Jobicy, Remotive and employers' boards on Greenhouse, Workable, Lever and Ashby, in every profession, each shown once; filters, ranking by skills, meaning, level and saved choices, with reasons; open to guests; scheduled refresh; labeled fictional roles. See [LIVE_JOBS.md](LIVE_JOBS.md). |
| Workshops | `/workshops` | M5 | Verified live sessions and self-paced practice with bookmarks, calendar export and private submissions. |
| Learning roadmap | `/learning-roadmap` | M5 / FR-5.1–5.2 pilot | Roadmaps with saved progress, and a plan by month worked out from the weekly hours, the profile and what current jobs ask for. See [learning pilot](LEARNING_ROADMAP.md). |
| Project ideas | `/learning-roadmap/projects` (`/projects` redirects) | M5 / FR-5.3 | Available: up to three projects picked by fixed rules to practise several skill gaps at once, with the reason, above the full library. A brief can be adapted to the student by AI, checked by code. See [PROJECT_IDEAS.md](PROJECT_IDEAS.md). Personal project editing belongs in Profile. |
| CV & Portfolio | `/documents` (legacy `/cv`, `/portfolio` redirect) | M6 / FR-6.4–6.6 UI integration | Updated supplied builder inside AppShell with its own CV/portfolio tabs, local editing and browser PDF. Starts with fictional sample content. **Generate with AI** (DeepSeek via OpenRouter, server-side) rewrites the owner's notes and removes facts not found in them; see [AI.md](AI.md). Simple CV remains at `/cv/saved`. |
| CV analysis | `/cv-analysis` | M6 / FR-6.2, 6.4 | Pilot: deterministic comparison of the saved profile with a saved, linked or pasted job (skills with proof weighting, experience, role fit, education), next steps, optional grounded AI explanation. See [CV_ANALYSIS.md](CV_ANALYSIS.md). Uploaded-file analysis per section remains planned. |
| Publication tools (contextual) | `/portfolio/publication`, shared `/p/[slug]` | M6 / FR-6.4–6.5 pilot | Source-grounded preview, private choices, explicit selected-field publication and revocation remain separate from local builder edits. Included under the unified CV & Portfolio navigation entry. See [portfolio contract](PORTFOLIO.md). |
| Application agent | `/applications/[jobId]` | M7 / FR-7.1–7.5, 7.9–7.10, 7.12–7.14 | Pilot: a state graph checks the job, writes and reviews a CV text and letter, checks every sentence in code, and waits for approval. Approved applications for fictional jobs can be sent to a practice employer (Mock ATS) under the student's rules, once, with a history. Real employers get nothing. See [APPLICATION_AGENT.md](APPLICATION_AGENT.md). |
| Applications | `/applications` | M7 / FR-7.6–7.7 | My jobs: every job under what it needs, with one button ([APPLICATIONS.md](APPLICATIONS.md)). Private manual tracker works; exact document/channel references, status changes are kept as dated history; integrations remain. |
| Applications: Add a job | `/applications/add` | M4, M7 | Available: text, screenshot or link becomes a checked form; private to the student ([ADD_A_JOB.md](ADD_A_JOB.md)). |
| Applications: My results | `/applications/results` | M7 / FR-7.8, 7.11 | Available: reply and interview counts, correctable days, chance-tested comparisons and next steps ([APPLICATION_INSIGHTS.md](APPLICATION_INSIGHTS.md)). |
| Graduation simulator | `/graduation-simulator` | M8 / FR-8.1 | Available: prerequisite graph, failed or delayed courses and the effect on graduation. See [GRADUATION_SIMULATOR.md](GRADUATION_SIMULATOR.md). |
| AI assistant | `/career-assistant` | M9 / FR-9.1 | Stretch: owner-scoped context, grounded conversations and service limits. |
| Guide robot | Every signed-in student page | M9 / FR-9.1 | Available: explains every page, points at the exact place, answers site questions without AI, and does small tasks after Confirm, with Undo ([GUIDE.md](GUIDE.md)). |
| Admin pages | `/admin`, `/admin/jobs`, `/admin/sources`, `/admin/careers`, `/admin/statistics`, `/admin/log` | Admin / FR-A.1–A.5 | Built: jobs, source tiers, careers, skills, free courses, statistics, one action log, role checked by API and database (`ADMIN.md`). Experience levels are fixed on purpose. |
| Feature directory | `/features` | Navigation, owner design request | Available: grouped tools, truthful status and direct destinations. |

## Design and acceptance boundary

The workspace uses graphite surfaces, a single chartreuse accent, consistent line
icons, readable type, bordered cards, a grouped sidebar and focused page headers.
Logo/account controls stay fixed while navigation scrolls without a visible
scrollbar. Collapsed links retain accessible names; mobile uses the existing
keyboard-accessible native dialog. Planned sidebar links disable speculative
prefetch, avoiding unnecessary auth/profile requests for unused modules.

Acceptance for this increment: all student features have stable destinations;
working routes remain usable; planned/stretch pages disclose their scope and
offer a real next action; guests cannot access them; private responses are
no-store/noindex; active navigation, collapse persistence, last-item mobile
navigation and narrow reflow work. No AI generation, uploads, publishing or
application submission is implemented by a visual scope page.

Light theme, full module interfaces, comprehensive screen-reader/contrast checks
and physical-device review remain separate work. Continue the existing roadmap's
core implementation sequence; do not count these design destinations as feature
completion or restart previously completed audits without a concrete reason.

## Verification evidence for this increment

- Lint, TypeScript, all 53 local tests and the production build passed.
- Four targeted desktop/mobile guest/navigation cases passed, including direct
  entry to every registered private feature with misleading local demo data.
- The development temporary-account suite passed existing profile, matching,
  skill-check/CV, tracker isolation, password and logout checks plus all ten new
  planned destinations. Verified active links, no-store/noindex, collapsed-state
  persistence, mobile last-item navigation, Escape/focus return and narrow reflow.
  Identities were removed afterward; no mail was sent.
- Reviewed directory and mobile scope-page screenshots. Fixed a mobile step-number
  wrap and verified the marker at 320px in a focused browser check. The new marker
  assertion is retained in the live verifier for subsequent runs.
- Initial sandboxed `npm test` could not read Windows user information; the same
  suite passed outside that restriction. This was an environment failure.
- No deployment, production migrations, AI calls or latest remote CI result.
