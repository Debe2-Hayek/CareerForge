# Application insights

`/applications/results` ("My results" in Applications) shows a student what their own applications say: who replies, where applications stop, and what to
do next. It is counted by plain code from the tracker's dated history. No AI is used, and only the owner can see it.

## Rules
All of them are in `src/lib/application-insights/model.ts` and tested in `model.test.ts`.

- **What counts:** a job counts from "Applied" on. Set back to "Saved", it stops counting. Moving back to an earlier status is
  a correction and undoes the later steps.
- **Reply rate:** only applications that were answered or have waited 14 days. Newer ones are shown as "not counted yet".
- **Removed jobs** still count after applying. Dropping refusals would flatter the result. "Leave out" takes one out on request.
- **Real and practice** applications are never mixed.
- **Comparisons** need at least 5 applications on each side. "A clear difference" means Fisher's exact test, corrected for the
  number of comparisons (Bonferroni), is under 5%. Otherwise the page says it could be chance.
- **Range:** with fewer than 30 applications the page also shows the 95% Wilson interval of the reply rate.
- **Days** are when the tracker was updated, unless the student corrects them.

## Data
Migration `202612270004_application_insights.sql`:
- `application_events.happened_on`: the corrected day. `created_at` never changes.
- `set_application_dates(job, dates)`: owner only, in order, not in the future, not before three years ago.
- `leave_out_application(job)`: owner only, only for a job no longer in the tracker. Adds a line; deletes nothing.
- New history lines also keep whether the job was practice, its work mode and its region.

API: `PUT` and `DELETE /api/v1/application-insights`.

## Instructor questions
1. *Why not simply show a percentage?* One reply from two applications is "50%", which means little. The page shows counts, and
   the range the real rate could lie in.
2. *Why Fisher's exact test?* It stays correct for small groups, where the usual chi-squared test does not.
3. *Why wait 14 days?* An application sent yesterday has not been ignored. Counting it would make the rate look worse each time
   the student applies.
4. *Does it say why employers refuse?* No. It shows what happened together, and says so.
5. *Can a student change history?* Only the day something happened. The moment it was recorded stays, and rows cannot be deleted.

## Checks
`npm test`, `npm run test:rls` (development) and `scripts/verify-insights-live.mjs` (development, temporary student).
