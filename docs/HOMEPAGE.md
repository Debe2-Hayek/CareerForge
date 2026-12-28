# Homepage

One page for visitors who have never heard of CareerForge. Code: `src/components/public-home.tsx`,
`src/components/home/`, `src/components/landing-nav.tsx`.

| Section | Job | Real or example |
| --- | --- | --- |
| First screen | What it is, for whom, two next steps | Example profile, labelled |
| Job search | Something useful before signing up | Real: `/jobs?q=…`, real count |
| Claims and evidence | The problem and the difference | Example |
| Forge ("How it works") | Five steps from CV to proof | Example, labelled |
| Typed strip ("Features") | What the screens look like | Example, labelled |
| Three questions | What is unusual here | Graduation and career examples run the real rules; the job match is drawn |
| Tools, promises, questions, footer | Find, trust, decide | Real links and numbers from the catalogues |

## Decisions

- **Made for each visit, with an hourly number.** The strict script rule needs that, see `docs/SECURITY_POLICY.md`. Visitors wait at most one second for the number of jobs. `src/lib/home-server.ts` reads
  the count with the public key; on any failure it returns null and the heading appears without a number.
- **No job adverts on the page.** Several sources require a credit and a link beside each advert, so the page shows the count
  and leads to the search, where those rules are already followed.
- **The graduation example is worked out on the server** (`src/lib/home-demos.ts`): one answer per course is sent, so the
  simulator's code is not downloaded by visitors. A test checks that it stays meaningful in every season.
- **No invented trust:** no user counts, reviews, logos or certifications. The promises describe what the product does.
- **Structured data** comes from the same list as the visible questions, so the two cannot differ.
- `/jobs` is marked "do not index" in `next.config.ts`, so it is not in the sitemap.
- Share picture: `src/app/opengraph-image.png`, drawn from our own headline, font and the Phosphor icons.

## Measured (production build on a laptop, 27 December 2026)

| | 1280 px | 390 px, slow 4G, processor slowed four times |
| --- | --- | --- |
| Main content visible | 0.3 s | 2.0 s |
| Layout shift, whole page scrolled | 0 | 0 |
| Downloaded | 400 KB | 398 KB |

Accessibility scan (axe, WCAG A and AA): no problems, dark and light, 1280 and 390 px. No sideways scrolling at 320, 390, 768,
880, 1024, 1280, 1440 and 1920 px. Tests: `tests/e2e/homepage.spec.ts`, `src/lib/home-demos.test.ts`.
