# Earlier versions of the main CV

Report requirement FR-6.6. The builder saves by itself, and every save used to replace the last one. Now earlier versions stay.

**Where:** CV & Portfolio, "Versions" (`/documents/versions`).

## When a version is kept
The rules are in the database (`202612300001_cv_versions.sql`), so no page can skip them.

| When | Why |
|---|---|
| The CV changes after a pause of 10 minutes | The earlier editing session was finished |
| Three or more parts change in one save | AI rewrote the CV; the one before must not be lost |
| 30 minutes of steady editing | A long session keeps steps in between |
| The student gives it a name | For example "CV for internships" |
| A job is marked as applied | Answers "which CV did I have when I applied?" The job is written on the version |
| Before a restore | So a restore can always be undone |

The same CV is not kept twice in a row, and the built-in example person is never kept. The newest 50 stay. Named versions and
those used for an application are not pushed out (up to 200).

## What the student can do
Read a version as it prints, download it as a PDF, see in plain words what changed since, restore it, name it and delete it.
A restore changes the CV and the portfolio draft. The published website changes only when the student updates it.
If the CV changed in another tab, a restore is refused, so newer work is not overwritten.

## Privacy
Only the owner can reach a version; the tables are closed and every function checks the signed-in user. Versions are part of
"Download my data" and are removed with the account. A photo is stored once, however many versions use it, and is
removed with the last version that needs it.

## Texts sent by the application agent
These are separate: `application_submissions` keeps the exact tailored CV text and letter of every application sent
(`APPLICATION_AGENT.md`).

## Printing (fixed at the same time)
In the dark theme the sheet around a CV was printed black, the "Professional bullet" style had no margins and an extra page, and
empty bullets were printed. Now the sheet is white in both themes, every page has margins, and the side colour of the Modern
style runs down every page.

## Checks
- `node scripts/validate-cv-versions-migration.mjs`: all rules, inside a transaction that is always rolled back.
- `scripts/verify-cv-versions-live.mjs`: the whole flow in a browser, printing, privacy, accessibility, both themes and sizes.
- `src/lib/cv-versions.test.ts`: the plain-words comparison and the API's answers.

## Questions an instructor may ask
- **Why not keep every save?** The builder saves about a second after each edit. A list with hundreds of nearly equal entries helps nobody.
- **Why whole copies and not only the differences?** A whole copy can be opened and restored by itself and cannot be damaged by a fault in another one. The large part, the photo, is shared.
- **How does it say what changed?** Ordinary code compares two versions. No AI is involved, so it cannot invent a change.
