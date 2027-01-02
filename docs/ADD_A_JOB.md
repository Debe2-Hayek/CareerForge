# Add a job

A student keeps a job found outside CareerForge. Address: `/applications/add` (with `?edit=<id>` to change one).

## From text to form

1. **Input:** pasted text, a screenshot or PDF, or a link.
   - A picture is made smaller in the browser and read on our own server with Tesseract (English, French, Arabic). It is not stored.
   - A link is opened only for Greenhouse, Lever, Ashby and Workable, through their public interfaces (`src/lib/jobs/read-link.ts`).
2. **AI:** one call (`job_read`, 30 a day per student) returns the fields as JSON.
3. **Check against the text** (`src/lib/jobs/read-job.ts`): title, company, place and skills must stand in the text word for word, the day of the
   date and the numbers of the salary too. Work mode and type need a word for them. Anything else is dropped and the student is asked.
4. **Rules without AI** find the skills, level, contact address, WhatsApp number and warnings. They also fill the form when the AI is not available.
5. **The student checks and saves.** Nothing is stored before that, except the AI's answer, kept like every AI answer for 30 days.

Then the job opens on its own page and works like every other one: writing, follow-up, results, CV analysis.

## Storage and privacy

- The job is a row of `job_postings` with `source = 'own'` and an `owner_id`, so no other feature needed a second version.
- Row level security shows it to its owner only. The search, the counts, the import and the admin functions leave it out. `fetched_at`
  stays empty, and everything public asks for a recent one, so there are two independent barriers.
- Writing goes only through `save_own_job()`, which takes the owner from the session. At most 200 own jobs.
- Removing it from My jobs deletes it. "Undo" adds it again under the same id. Deleting the account deletes it too, and "Download my data" contains it.

## Instructor questions

- **Why not read a LinkedIn link?** LinkedIn's rules forbid automated access. Text the student copies is the student's own action.
- **Why not open any link the student gives?** A server that opens any address can be sent into a private network (server-side request
  forgery). A fixed list of four hosts removes that risk.
- **Can an advert trick the AI?** Text such as "ignore your instructions" is treated as data, and every field is compared with the advert
  afterwards. The AI has no tools and saves nothing.
- **Why not one table for own jobs?** Saved jobs, the writer, results and CV analysis all refer to `job_postings`. A second table would
  need a second version of each. The cost is that every public reader must leave own jobs out, which the database test checks one by one.

## Checks

- `src/lib/jobs/own.test.ts`: chat message, Arabic text, invented fields, scams, contacts, hosts, every error.
- `scripts/verify-own-jobs-rls.mjs` (part of `test-rls.mjs`): another student, an admin, a visitor, search, import, limits, account deletion.
- `scripts/verify-own-jobs-live.mjs`: the whole way in the browser, contrast and width in dark and light at 1280 and 390.
- Tried with the real AI on 2 January 2027: eight invented adverts (chat, LinkedIn page, French, Arabic, planted instruction, a friend's
  message, no job, scam), no wrong field, and one real job from each of the four boards.
