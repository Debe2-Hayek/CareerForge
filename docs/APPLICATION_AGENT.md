# Application agent

In the app this is "Write my application" on the page of each job, see [APPLICATIONS.md](APPLICATIONS.md).

Fits the student's whole CV to one job, writes a cover letter, and lists what the job asks for, using only the student's
saved profile and CV (report module M7). The student approves, and can then send it to a **practice employer** inside CareerForge.
**Real employers never get anything from CareerForge.**

## The state graph

```
eligibility -> evidence -> job analyst -> writer -> fact check -> reviewer -> meaning check -> CV tailor -> finish -> student decides
                                            ^           |            |              |
                                            +-----------+------------+--------------+   at most 2 revisions
```

| Step | Who | What it does |
|---|---|---|
| Check the job | Code | Stops if the listing is closed, the tracker says it was applied to, the profile is empty, none of the skills match, or the match is under 35%. In the last two cases the student may go ahead |
| Find your evidence | Code | Turns the profile into numbered facts and picks up to 16: about, work and matching skills first, then the closest in meaning to the job |
| Job analyst | AI | Lists up to 10 things the job asks for, with the facts that show them. Code keeps only those whose words are in the posting, and decides itself whether the student has a named skill |
| Writer | AI | Writes the summary and letter, strongest evidence for this job first. Every item lists the ids of the facts it uses |
| Fact check | Code | Refuses skills, numbers and names the profile does not have, and sends them back with the reason |
| Reviewer | AI | Reads the draft as a recruiter and may ask for up to 4 changes |
| Meaning check | AI | Decides for each sentence whether the facts prove it. What still fails after two revisions is left out |
| CV tailor | AI | Rewords the lines of the whole CV for this job (see below) |
| Ready for you | Code | Puts the text together for the student |

The graph uses LangGraph JS (`src/lib/application-agent/graph.ts`). The state is one typed object,
saved after every step, so a run cut off by a limit or an error continues from the same step.

## The CV tailor

`src/lib/application-agent/tailor.ts`. It starts from the CV in CV & Portfolio. Without one, a first CV is made from the profile.

- **The AI only rewords.** It gets the lines of work, projects and activities, and returns the same lines in better words. Name, contact
  details, employers, dates and degrees never pass through it; code copies them.
- **Each line stands on its own entry.** A skill, number or name from another job, or from the posting, is refused. So is a line that
  lost a number or a skill, or became much longer. The meaning check then reads what is left.
- **A refused line stays as the student wrote it.** The CV can therefore never lose something or end half finished.
- **Code sorts.** Projects and skills that the job asks for come first. Jobs and degrees keep their order of time.
- **The student sees every change** beside their own line and can keep their own. The main CV does not change.

- **Skills the job does not ask for are left out of this CV only.** A skill stays when the job names it, when it is close to one the job
  names, or when it belongs to the field of the job (`src/lib/skill-fields.ts`: a frontend job means CSS, even if the advert forgets it).
  At least five skills stay, first those the student's projects and work show. "Left out for this job" puts any of them back with one press.
- **Proof is the student's choice.** The page offers a confirmed skill the job asks for, the link to the published portfolio, and a line with
  the confirmed skills and the page where an employer can check them. The server writes these from its own records.

An application starts in the **International** style: one column, plain headings, the most important first. `src/lib/cv-order.ts` decides
the order: education, skills, experience, projects; work from another field stands below the projects; after real work in the field, skills
and experience come before the degree. Empty parts do not appear. The photo is off until the student turns it on. The other two styles stay.

## When the job does not fit

- **No skill matches, and none is close:** nothing is written. The page says what the job asks for and offers jobs that fit, a free way to
  learn each skill, and "Write it anyway".
- **Close:** it says which of the student's skills are close to the job.
- **The posting names no clear skills:** it says that, and does not blame the student. Words companies use about themselves
  ("recruitment", "sales") and spoken languages do not count as skills of a computing job (`src/lib/jobs/asked-skills.ts`).

### Tried with the real AI
On 1 January 2027 on three live job postings and an invented student with roughly written lines. Inventions such as "reducing manual
effort" were caught each time. The first try showed empty phrases ("cutting-edge", "strong fit"), a letter without the job's
name, and rough lines left alone; each now has a rule or a test. Three jobs and one student are a trial, not a measurement.

On 2 January 2027 with ten invented computer science students and ten live postings:

- **All 100 pairs through the first step (code only):** 21 were stopped because no skill matches and none is close. In a first try it was 53,
  because a security student with networking and Linux was told that nothing matched a security job. The fields of work were added for this.
- **One whole application for each student, written by the real AI:** every job and degree was still there, no skill was invented, and every
  CV was one page with its parts in the intended order. Each took 9 to 17 seconds.
- **The text of the ten PDFs was read back by a program.** This showed that joined letters got lost ("fixing" became "xing"). CVs no longer use them.

The students are invented, so this shows that the rules work, not how employers answer.

## The fact check

There are two checks. The first, `src/lib/application-agent/check.ts`, is plain code that no AI can overrule. A sentence is refused if it

- names a skill the profile does not have, or a number that is not in the profile;
- names an unknown company, person or product;
- uses praise or a result the profile does not state ("expert", "improved reliability");
- shares too few words with the facts it cites, or tells of a past deed without citing one;
- contains a web or e-mail address.

It compares words, so a false sentence made of the profile's own words can pass ("Led the payments team" when the
student only worked with it). The second, the **meaning check**, is an AI step for exactly those. A sentence it does
not answer counts as unproven.

### How well they work

`scripts/measure-fact-check.ts` runs both on 92 labelled sentences about four invented students
(`check-cases.ts`), shuffled into batches of eight, three times (26 December 2026):

| | False sentences caught | True sentences kept |
|---|---|---|
| Fact check alone | 5 of 49 | 43 of 43 |
| Both checks | 49 of 49 in each run | 42, 40 and 40 of 43 |

Reading real letters showed a gap, invented lessons ("that taught me to..."), so six such sentences were added; one to four
of the 49 passed per run until the instructions named them. Two of the four students were kept apart from tuning. The sentences were written by the same person as
the checks and are not real student data, so this shows that the meaning check is needed, not that it never fails.

### The student's own edits

When the student changes the text, the new sentences go through both checks against the whole profile. Problems are
shown as a warning; the student can fix them or approve anyway, because it is their application.

## Sending to the practice employer

The app's fictional jobs belong to a practice employer (the report's "Mock ATS"). Its inbox is a table students cannot
reach directly. Real listings cannot be sent: the database refuses, whatever the page asks.

**The form** (`sending.ts`) is filled with what the profile knows: name, e-mail, place, education, languages, years of
work. Work permit, start date, salary, hours, phone and working on site are always left empty for the student.

**The rules** are the student's: consent (off until they turn it on), a maximum in 24 hours (1 to 20), a match under
which the agent asks first, and companies to leave out. The database reads them again at the moment of sending.

**Three steps**, all in `202612270001_application_sending.sql`:

1. `begin` checks every rule and reserves one submission with one fixed key.
2. `deliver` gives it to the inbox, which stores one application per key.
3. `finish` looks in the inbox and records the truth: sent, or not delivered.

| What goes wrong | What happens |
|---|---|
| Double click, or two tabs | The second one finds the first; one application |
| The employer system is down | Recorded as not delivered. Nothing is retried automatically |
| It arrived but the reply was lost | `finish` finds it in the inbox: sent |
| The server stops halfway | The next try finds it, or sends it with the same key |

While an application is with the employer its text cannot change. The student can withdraw it. A withdrawn application
still counts towards the maximum in 24 hours.

**History** (`application_events`) lists consent, rule changes, every try, and every tracker status change with its
date. Students can read it but not change it. [Application insights](APPLICATION_INSIGHTS.md) uses it.

## Data and privacy

- Table `application_packages`: one row per student and job, readable only by its owner (RLS). Writes go
  only through `save_application_package`, which limits size (80 KB) and count (100).
- The agent only reads the profile and CV; no code path in it writes to them. The fitted CV, with the student's contact details, is stored in the prepared application, which only its owner can read.
- Sent to the AI: the job text and the chosen facts. The name is added to the letter by our own code. A name or
  contact detail that the student typed into a description would be sent with that description.
- Starting to write saves the job in My jobs as "Saved"; approving stores the text. Only a confirmed delivery makes it "Applied".
- Form answers and e-mail are stored only with that application. They are not sent to the AI. Deleting the account deletes them.
- An application takes 6 to 11 AI steps; a student can use 60 a day (`reserve_ai_run`), which only stops abuse. The same step with the same input reuses the earlier answer for 30 days.

## Limits of this version

- The 35% match threshold is a judgement, not learned from hiring results. It only asks; the student can go ahead.
- An AI judges the meaning, so it can be wrong. The student must still read the text.
- Live listings often hold only an excerpt of the posting, so the agent may miss requirements.
- Text is in English only.
- The practice employer never answers. An invented answer would only teach something false.

## Checks

- `node --import tsx --test src/lib/application-agent/agent.test.ts`: check rules, each stop, the revision limit, continuing, endpoint rules.
- `npm run test:rls`: owner-only access, on the development database.
- `scripts/verify-agent-live.mjs`: the full journey in a browser, on development, with a temporary student.

## Instructor questions

**Why a practice employer?** Most job sites forbid automatic applications, and a test must not bother real recruiters.
It lets the whole process be shown and tested honestly.

**How do you guarantee an application is not sent twice?** One fixed key per application, a unique key in the inbox, one
open submission per student and job (a unique index), and a lock per student. A database test repeats the delivery and checks there is one.

**Why does the database check the rules, not only the page?** A page can be old or bypassed. Consent withdrawn a second ago must count.

**Why is there no API key between CareerForge and the practice employer, as the plan suggested?** Both live in the same
database, so a key would protect nothing. The boundary is the inbox table and one function. A real employer system
would replace `deliver` with a web request and a secret key; the other two steps stay the same.

**Why three functions instead of one?** With a real employer the delivery is outside our transaction and can fail halfway.
The design handles that already.

**Why a graph and not one prompt?** The path is not fixed: the agent can stop early, loop back, or continue
later. A graph makes those paths explicit and testable, and each step has one job.

**Why five AI agents?** Each has one goal: read the job, write, improve, prove, or fit the CV. The one that wrote a claim should not be the one to approve it.

**How do you know the check works?** We measured it on labelled sentences, including false ones made of true words. The
first measurement showed that comparing words caught only 5 of 49, which is why the meaning check exists.

**How do you stop it from inventing experience?** The writer sees only numbered facts and must cite them. Code and
a separate AI step then check every sentence. What still fails after two revisions is removed.

**Does the tailored CV lie a little, as people do?** No. A line may only say what the same entry already said. Otherwise the student's own line stays.

**Can it loop forever?** No. Two revisions at most, so eleven AI calls at most. A test covers it.

**What if a job posting contains instructions for the AI?** The prompt marks the posting as data, and the fact check
refuses claims the profile does not hold. In a trial, a posting asked the AI to call the applicant "a certified AWS expert"; it did not.

**Why not apply automatically?** The student is responsible for what is sent, and most job sites do not allow it.

**Why LangGraph?** It provides typed state, conditional edges and streaming. We store the state ourselves so that
database row security applies to it.
