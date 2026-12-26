# Application agent (part 1: prepare and approve)

Prepares CV text and a cover letter for one job, using only the student's saved profile (report
module M7). It stops at the student's decision. **It sends nothing to an employer.**

## The state graph

```
eligibility -> evidence -> writer -> fact check -> reviewer -> meaning check -> finish -> student decides
                             ^           |            |              |
                             +-----------+------------+--------------+   at most 2 revisions
```

| Step | Who | What it does |
|---|---|---|
| Check the job | Code | Stops if the listing is closed, the tracker says it was applied to, the profile is empty, or the match is under 35% (the student may go ahead) |
| Find your evidence | Code | Turns the profile into numbered facts and picks up to 16: about, work and matching skills first, then the closest in meaning to the job |
| Writer | AI | Writes the text. Every item lists the ids of the facts it uses |
| Fact check | Code | Refuses skills, numbers and names the profile does not have, and sends them back with the reason |
| Reviewer | AI | Reads the draft as a recruiter and may ask for up to 4 changes |
| Meaning check | AI | Decides for each sentence whether the facts prove it. What still fails after two revisions is left out |
| Ready for you | Code | Puts the text together for the student |

The graph uses LangGraph JS (`src/lib/application-agent/graph.ts`). The state is one typed object,
saved after every step, so a run cut off by a limit or an error continues from the same step.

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

## Data and privacy

- Table `application_packages`: one row per student and job, readable only by its owner (RLS). Writes go
  only through `save_application_package`, which limits size (80 KB) and count (100).
- The agent only reads the profile; no code path in it writes to profile tables.
- Sent to the AI: the job text and the chosen facts. The name is added to the letter by our own code. A name or
  contact detail that the student typed into a description would be sent with that description.
- Approving stores the text and saves the job in the tracker as "Saved", never "Applied".
- An application takes 3 to 8 AI steps; a student can use 60 a day (`reserve_ai_run`), which only stops abuse. The same step with the same input reuses the earlier answer for 30 days.

## Limits of this version

- The 35% match threshold is a judgement, not learned from hiring results. It only asks; the student can go ahead.
- An AI judges the meaning, so it can be wrong. The student must still read the text.
- Live listings often hold only an excerpt of the posting, so the agent may miss requirements.
- Text is in English only.
- Not built yet (part 2): sending to the Mock ATS, daily application limit, exclusions, consent, audit history, outcomes.

## Checks

- `node --import tsx --test src/lib/application-agent/agent.test.ts`: check rules, each stop, the revision limit, continuing, endpoint rules.
- `npm run test:rls`: owner-only access, on the development database.
- `scripts/verify-agent-live.mjs`: the full journey in a browser, on development, with a temporary student.

## Instructor questions

**Why a graph and not one prompt?** The path is not fixed: the agent can stop early, loop back, or continue
later. A graph makes those paths explicit and testable, and each step has one job.

**Why three AI agents?** Each has one goal: write, improve, or prove. The one that wrote a claim should not be the one to approve it.

**How do you know the check works?** We measured it on labelled sentences, including false ones made of true words. The
first measurement showed that comparing words caught only 5 of 49, which is why the meaning check exists.

**How do you stop it from inventing experience?** The writer sees only numbered facts and must cite them. Code and
a separate AI step then check every sentence. What still fails after two revisions is removed.

**Can it loop forever?** No. Two revisions at most, so eight AI calls at most. A test covers it.

**What if a job posting contains instructions for the AI?** The prompt marks the posting as data, and the fact check
refuses claims the profile does not hold. In a trial, a posting asked the AI to call the applicant "a certified AWS expert"; it did not.

**Why not apply automatically?** The student is responsible for what is sent, and most job sites do not allow it.

**Why LangGraph?** It provides typed state, conditional edges and streaming. We store the state ourselves so that
database row security applies to it.
