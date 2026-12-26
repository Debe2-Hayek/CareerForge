# Application agent (part 1: prepare and approve)

Prepares CV text and a cover letter for one job, using only the student's saved profile (report
module M7). It stops at the student's decision. **It sends nothing to an employer.**

## The state graph

```
eligibility -> evidence -> writer -> fact check -> reviewer -> finish -> student decides
                             ^           |            |
                             +-----------+------------+   at most 2 revisions
```

| Step | Who | What it does |
|---|---|---|
| Check the job | Code | Stops if the listing is closed, the tracker says it was applied to, the profile is empty, or the match is under 35% (the student may go ahead) |
| Find your evidence | Code | Turns the profile into numbered facts and picks up to 16: about, work and matching skills first, then the closest in meaning to the job |
| Writer | AI | Writes the text. Every item lists the ids of the facts it uses |
| Fact check | Code | Refuses unsupported sentences and sends them back with the reason |
| Reviewer | AI | Reads the draft as a recruiter and may ask for up to 4 changes |
| Ready for you | Code | Removes any sentence that still fails the check |

The graph uses LangGraph JS (`src/lib/application-agent/graph.ts`). The state is one typed object,
saved after every step, so a run cut off by a limit or an error continues from the same step.

## The fact check

`src/lib/application-agent/check.ts` is plain code; the reviewer cannot overrule it. A sentence is refused if it

- names a skill the profile does not have, or a number that is not in the profile;
- names an unknown company, person or product;
- uses praise or a result the profile does not state ("expert", "improved reliability");
- shares too few words with the facts it cites, or tells of a past deed without citing one;
- contains a web or e-mail address.

It compares words, not meaning. It can refuse a true sentence, and a false one made only of words from
the profile could pass. That is why the student must read and approve the text, and can see the facts behind it.

## Data and privacy

- Table `application_packages`: one row per student and job, readable only by its owner (RLS). Writes go
  only through `save_application_package`, which limits size (80 KB) and count (100).
- The agent only reads the profile; no code path in it writes to profile tables.
- Sent to the AI: the job text and the chosen facts. The name is added to the letter by our own code. A name or
  contact detail that the student typed into a description would be sent with that description.
- Approving stores the text and saves the job in the tracker as "Saved", never "Applied".
- Limit: 15 AI steps a day (`reserve_ai_run`). The same step with the same input reuses the earlier answer for 30 days.

## Limits of this version

- The 35% threshold and the word-share thresholds were set by hand on a few invented examples, not on real data.
- The student's own edits are not checked, and the page says so.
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

**Why two AI agents?** The reviewer sees the draft fresh, with a different goal. It only suggests; the code decides.

**How do you stop it from inventing experience?** The writer sees only numbered facts and must cite them. Code then
checks every sentence. What still fails after two revisions is removed.

**Can it loop forever?** No. Two revisions at most, so five AI calls at most. A test covers it.

**What if a job posting contains instructions for the AI?** The prompt marks the posting as data, and the fact check
refuses claims the profile does not hold. In a trial, a posting asked the AI to call the applicant "a certified AWS expert"; it did not.

**Why not apply automatically?** The student is responsible for what is sent, and most job sites do not allow it.

**Why LangGraph?** It provides typed state, conditional edges and streaming. We store the state ourselves so that
database row security applies to it.
