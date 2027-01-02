# Applications: one place, one next step

One menu item replaces three (Applications, Application agent, Application insights). Everything they could do is kept.

| Page | Address | What it is for |
|---|---|---|
| My jobs | `/applications` | Every job once, under what it needs, with one button |
| One job | `/applications/[jobId]` | Write, Apply, Wait, Answer: one box says what to do now |
| My results | `/applications/results` | One sentence and one piece of advice; the numbers are behind "Show details" |

Old addresses lead here: `/application-agent?job=x` to `/applications/x`, `/application-insights` to `/applications/results`.

## Who decides the next step

Plain code, no AI: `nextStep()` in `src/lib/tracker/next-step.ts`. It reads the status, the dates, whether the listing is open, and
what is already written. The same job always gives the same step.

| The job is | Group | Button |
|---|---|---|
| Offer | Do this next | What to check |
| Interview | Do this next | Get ready |
| Saved, text approved | Do this next | Send it |
| Saved, text written | Do this next | Read and approve |
| Saved, writing cut off or stopped | Do this next | Continue / See why it stopped |
| Saved, closes within 7 days | Do this next | Write my application |
| Applied, silent for 14 days | Do this next | Copy follow-up |
| Saved | To apply | Write my application |
| Applied | Waiting for an answer | none |
| Said no, or closed before applying | Finished (folded) | none |

Offers come first, then interviews, jobs that close soon, follow-ups, and the rest. Only the first button is bright.

## Choices and why

- **At most two levels.** The Nielsen Norman Group advises showing the few important options first and not going deeper than a second
  level ([progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/)). So rules, history, numbers and the
  steps of the agent are one press away, never two.
- **Finished things stay plain.** GOV.UK shows completed tasks without colour, so attention goes to what is left
  ([task list](https://design-system.service.gov.uk/components/task-list/)).
- **Little typing.** Entering everything by hand is a common reason given for giving up on a tracker. "I applied" and "I got an
  interview" are buttons, writing for a job also saves it, and the history fills itself.
- **Follow-up after 14 days.** Published advice ranges from about one to two weeks, mostly from company blogs, not studies. The later
  end is used, because a message sent too early annoys.
- **Permission where it is needed.** The tick "Allow sending to practice employers" is asked on the form itself, once. It is stored as
  one of the student's rules and can be taken back under "Your rules and history".
- Real employers never get anything from CareerForge. The student sends, then presses "I applied".

## How you applied, and this week

- **One question, one press.** `application_channels` keeps one answer per job. It is separate from the history, so it survives Undo,
  a corrected status and a removed job.
- **Two groups, then the detail.** Someone I know, a recruiter and the university count as "through someone"; the rest as "on your own".
  Six small groups could almost never be compared. Each side needs 5 results, and Fisher's exact test, corrected for the number of
  comparisons, decides whether a difference is called clear.
- **Why ask at all.** In nine large firms, referred applicants were more likely to be hired
  ([Burks and others, 2015](https://www.iza.org/publications/dp/7382/the-value-of-hiring-through-employee-referrals)). In an older survey of about
  300 students in Lebanon, 55% used social connections to look for work ([LCPS, 2013](https://old.lcps-lebanon.org/featuredArticle.php?id=16)).
  The advice "ask a person first" appears only after 5 or more own applications with few or no interviews.
- **This week, and no reminders.** In a field trial, writing a job search plan raised applications by about 15%, and weekly reminders
  added nothing to it ([Abel and others, 2019](https://www.aeaweb.org/doi/10.1257/app.20170566)). So the page shows one sentence and one piece of advice where the
  student already is, and sends nothing. `lessonOf()` picks a clear result first, otherwise the next lesson each Monday.

## Instructor questions

- **Does applying through someone cause the interview?** The page cannot know: stronger candidates may also know more people. It reports
  what happened together and says so.

- **Why not a board with columns?** Columns show where jobs are, not what to do. On a phone they also need sideways scrolling.
- **What if the AI is not available?** Lists, statuses, follow-ups and results use no AI. Only "Start writing" does, and the page says so.
- **Can one student open another's job page?** The listing is public, but everything personal on it is read with the visitor's own
  rights (row level security), so they only ever see their own text, status and history.

## Checks

- `src/lib/tracker/next-step.test.ts`: every state and its button, unknown dates, the sentence above the list.
- `scripts/verify-applications-live.mjs`: all ten states, the page of one job, answers, unknown and unsaved jobs, a visitor, contrast
  and width in dark and light at 1280 and 390.
- `scripts/verify-agent-live.mjs`, `verify-insights-live.mjs`, `verify-tracker-live.mjs`: writing and sending, results, saving and conflicts.
