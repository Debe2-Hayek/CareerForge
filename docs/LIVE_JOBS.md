# Live job listings (M4, FR-4.1 to FR-4.5)

Real openings from eight permitted sources (a ninth, Jooble, waits for a key), in one table, shown once each, ranked for the person and refreshed three
times a day. No paid service. First version 19 November 2026; rebuilt 27 December 2026.

**Computer science only, since 31 December 2026** (owner's decision). Before that the catalogue held every profession: of 4,743
listings, 1,639 were computer science, and 928 of those were on-site in Europe. Now:

- A job is kept only when `fieldOf` (`src/lib/jobs/fields.ts`) gives it one of nine fields: web & software, AI, data, cloud,
  security, IT systems, testing, UI/UX design, product & IT projects. The title decides. An unclear title such as "Staff
  Engineer" needs the source's category or two computer skills in its text.
- Left out on purpose: paid tasks that grade AI answers ("AI trainer, French"), sales, marketing, graphic design, and
  engineering of buildings, machines and electronics.
- Each import also sorts the stored listings again, so a changed rule reaches all of them.
- The list shows Lebanon, the region and remote jobs open to Lebanon. On-site jobs in Europe need a visa and appear only when
  someone picks "Abroad", as a filter or a saved choice.

## Sources

Every row below was read from the provider's own pages on 27 December 2026. "Free to read" never means "free to apply":
**no source here lets us submit an application**, so CareerForge never does.

| Source | What it adds | Access | Rules we follow |
| --- | --- | --- | --- |
| Himalayas | Remote jobs open to people in Lebanon (about 1,900) | Free key; 60 requests a minute, 10,000 a day | Apply link unchanged, "Listing from Himalayas" link, shown only here, expired jobs removed |
| Arbeitnow | Jobs of every kind in Europe, mostly on-site (about 1,500) | No key | Link back. **Commercial use needs an agreement with them** |
| Greenhouse | Employers' own boards: Careem, Tamara, Bybit, Binance, Scale AI, Agoda, Ebury, Canonical, OKX | Public, per employer | Only published jobs; link to the original |
| Workable | Valsoft (Beirut), InfoQuest, Lucidya, Foodics, Salla | Public, per employer | As above; about one request a second |
| Lever | Trendyol, Dream Games, Aleph, Kpler, RWS, XM, Superside | Public, per employer | As above; one request a second |
| Ashby | Thndr, Ziina, Cohere, Cambly, Supabase, Constructor, ClickHouse, Percona, Railway, Camunda, Qlub | Public, per employer | As above |
| Jobicy | Remote jobs | No key | Credit and link; at most one read an hour |
| Remotive | Remote jobs | No key | Name and link Remotive; at most four reads a day; **never ask for an account to see the jobs** |
| Jooble | Jobs in the Emirates, Saudi Arabia, Egypt | A key per country, 100 requests a day | **Off**: nobody has registered for a key. It has no site for Lebanon |

The hourly and daily limits of Jobicy and Remotive are checked against the database before each import, so an import
started by hand respects them too.

On an employer's board we keep jobs in Lebanon and the region, and jobs whose place is "Worldwide", "Global" or "EMEA" when the
text does not exclude people in Lebanon. A bare "Remote" says nothing about the country, so it is left out.

Checked on 31 December 2026 and not used: **DeveLeb** (Lebanon's tech community; it blocks automatic readers), Remote OK (allowed,
but about 5 of 100 jobs are open to Lebanon), We Work Remotely (its API terms forbid storing its data), Working Nomads (no terms
found). `/jobs` links to DeveLeb, Bayt, HireLebanese and LinkedIn instead, and CV analysis compares any pasted job text.

Looked at and not used: SmartRecruiters (its robots.txt refuses automated readers), LinkedIn, Bayt and Indeed (no free,
permitted access). Add an employer board in `src/lib/jobs/sources.ts` after checking that it is public.

## From a source to the page

1. **Read** (`ingest.ts`, `fetch.ts`): only configured HTTPS hosts, no redirects, time and size caps. Different companies
   are read at the same time; requests to one company go one after another with a pause. One source failing changes
   nothing for the others, and its stored jobs stay until they are 7 days old.
2. **Clean** (`sources.ts`, `normalize.ts`): each item is checked against a schema and turned into plain text. Left out:
   jobs whose title or text excludes people in Lebanon, Gulf jobs reserved for other nationals, and adverts that are not
   one job (talent pools, "start your own business").
3. **Describe** (`fields.ts`, `text-signals.ts`): code reads the computer science field (nine), level, required years, work mode and
   skills. A small language model running on our own server turns the text into 64 numbers that stand for its meaning.
4. **Show once**: jobs with the same company, title and place (written the same way after cleaning) are one job. The
   employer's own board wins, then the site that had it first.
5. **Close**: a complete list closes what is missing from it (for Himalayas after 12 hours, because its pages can shift
   while we read). Other feeds close a job on its end date or after 3 days unseen. Nothing older than 7 days is shown. A closed job
   that someone saved stays in that person's tracker, marked "No longer active".

## Search and matching

`search_jobs` in the database filters, ranks and returns one page (at most 48), so the browser never loads the catalogue.

| Part of the score | Points |
| --- | --- |
| Skills in common, including those a skill shows (Next.js shows React) | up to 36 |
| Similar meaning between profile and job | up to 30 |
| Field: read from the profile, or **chosen** by the person | 24, or 45 |
| Level: same, one step away, two or more above | 10, 6, −15 |
| Place, way of working, job type the person chose | 14, 4, 4 |
| New | up to 5 |

- A search also accepts job words that mean the same: "tester" finds "QA Engineer", "programmer" finds "Software Developer".
  The typed word may be anywhere in the job; the others count only in its title. The list is in `search-words.ts`.
- Each further job of one company moves down a little, so one employer cannot fill the page.
- "What are you looking for?" changes the order and hides nothing. It is saved per person and only they can read it.
- The label (Strong, Good, Possible, Weak) leaves out the extra points for a choice: wanting a job is not fitting it. "Good"
  needs a shared skill or a similar meaning. Every reason on the card is a fact the student can check.
- `/jobs` is open to everyone, newest first; matching, saving and preparing an application need an account.

**Measured on 31 December 2026** (`npx tsx scripts/measure-job-matching.ts`, ten invented computer science students and graduates, the
first ten jobs each, on development): right field 64 → **100 of 100**, suitable level 62 → **89 of 100** against counting shared skills.
The same caution as below applies: the field is judged by the rules the ranking uses.
Search words (`measure-job-search.ts`): programmer 5 → 121, artificial intelligence 0 → 84, tester 3 → 13. "ux" used to match every "Linux"
job (218); a word of two letters must now stand alone (38).

**Many visitors at once:** twelve searches together used to pass the database's 3-second limit. Visitors who ask for the same list now
share one answer for a minute (`src/lib/shared-answer.ts`); 30 at once all got it, in 1.3 seconds at most. Signed-in people have their own ranking, so theirs is never shared.
**Before the change to computer science, measured** (`npx tsx scripts/measure-job-matching.ts`, ten invented profiles from nurse to backend student, the first ten
jobs each, 27 December 2026): right profession 58 → **98 of 100**, suitable level 68 → **98 of 100** against the old
"count shared skills" order. Slowest search 0.4 to 1.2 s from a laptop. Read it with care: the profession is judged by the same rules the
ranking uses, so it shows that the ranking obeys those rules, not that each job is right. "Before" and "after" use the same rules.

**Search words before that change, measured** (`npx tsx scripts/measure-job-search.ts`, 27 December 2026): nurse 1 → 3 jobs, doctor 2 → 12, lawyer
6 → 24, secretary 3 → 12, accountant 18 → 47, internship 17 → 103; none of 23 searches lost a result and a nonsense word still finds nothing.

## Applying

For any live job, "Prepare my application" opens the [Application agent](APPLICATION_AGENT.md): a CV text and a letter for
that job, checked against the profile and approved by the student, with copy buttons and a link to the employer's page. The student
applies there. Greenhouse, Lever, Ashby and Workable accept applications by API only with **the employer's own key**, and
Remotive forbids passing its jobs to other sites. Automatic sending therefore exists only for the practice employers.

## Scheduled refresh

`.github/workflows/jobs-refresh.yml` runs at 04:23, 12:23 and 20:23 UTC, and by hand from the Actions tab. It signs in as
`careerforge_job_importer`, which can write live listings and nothing else: tests show it cannot read users, profiles, saved jobs
or demo jobs. It has no password until one is set, so it cannot sign in before that.

Repository secrets: `JOBS_DATABASE_URL` (that login), `HIMALAYAS_API_KEY`, and optionally `JOOBLE_KEYS` (`ae:key,sa:key,eg:key`).
Without the first, the run fails with a clear message. The connection is encrypted and checks the server against Supabase's own
certificate (`scripts/supabase-root-2021.crt`, public, valid until April 2031). GitHub pauses schedules in a public repository after 60 days without any
activity; the Actions tab then shows a button to switch it on again.

By hand: `npm run jobs:ingest` (about two and a half minutes) or `npm run jobs:ingest -- --dry-run`.

## Tests

- `npm test`: parsers against real response shapes, exclusions, levels, professions, duplicates, matching, wording.
- `npm run test:rls`: expired, stale and duplicate jobs never shown; page cap; ranking; private preferences; what the import
  login is refused.
- `npm run test:jobs:live` (development server): totals against the database for every filter, search, paging, matching,
  preferences, guest view, unchanged apply links, saving, 320/768/1440 layouts.

## What an instructor may ask

- **Why not apply automatically?** The sources do not permit it without the employer's key, and a wrong application harms the
  student. We prepare, the student approves and sends.
- **Why is the ranking in the database?** It sees all jobs and returns 24. Ranking in the browser meant sending thousands of
  jobs to a phone, and the old page stopped at 500.
- **Is this AI?** The meaning part is: a small embedding model on our server. The rest is plain rules, so each reason can be shown
  and checked. No profile text goes to an outside service for matching.
- **Why a word list and not AI for search?** We measured it: for "truck driver" our small model's closest job was a customer success
  manager, and it found "similar" jobs for a nonsense word. It works on whole profiles, not on single words. Cutting word
  endings was also worse: "accountant" (when all professions were listed) returned about 300 jobs, mostly account managers.
- **How do you know two adverts are the same job?** Company without "GmbH/Ltd", title without "(m/f/d)", and place must be equal.
  Different wording is not merged, because hiding a real job is worse than showing it twice.
- **What if a source changes its format?** Its schema check fails, that source is skipped, the run shows a warning, and its jobs
  leave the page after 7 days instead of going stale.

- **Why computer science only?** The roadmaps, skill checks and careers teach computer science. Jobs of other professions had nothing
  behind them, and they hid the ones our students need.
- **How do you know the filter is right?** It was tuned on 4,743 real titles, reading samples of what it kept and dropped, and the
  difficult ones are tests. It leaves a job out when it cannot tell.

## Known weaknesses

- Few computer science jobs in Lebanon itself (about 50): no free, permitted source lists local on-site jobs. An agreement with a local
  job board would be the real fix.
- The search word list covers 24 common job words in English with some German and French; other words are searched as typed.
- Field, level and country rules are read from text by code; unusual wording can slip through. The dialog asks
  students to check the original posting.

## When the database is slow

The jobs page and the Overview wait 5 seconds for the person's own matches (`firstJobs` in `src/lib/jobs/search-server.ts`). After that they open with
the newest jobs, without match labels, and the jobs page asks for the matches again by itself. Before this, a slow database gave an error page.
