# Download my data

`/account/data` gives a student one ZIP file with everything CareerForge keeps about them.

| In the ZIP | For |
|---|---|
| `your-data.html` | Reading. Opens in any browser without internet and runs no scripts |
| `your-data.json` | Other programs |
| `proof/` | The files the student uploaded, unchanged |

## Decisions

| Question | Answer |
|---|---|
| Why a database function? | A few records are closed to the browser, such as saved AI answers. `export_my_data()` reads them for the person who calls it and nobody else. |
| What is left out? | Staff identities, file fingerprints and internal ids. Questions of an interview not taken yet, because that would be a way to cheat. An AI review appears once a person has decided. |
| Why is the ZIP written by our own code? | It needs 40 lines and no package. Files go out one at a time, so a large download does not fill the server's memory. |
| What if a file cannot be read? | It is tried twice, then named in `proof/NOT-INCLUDED.txt`. It is never dropped silently. |

## Tests

- `src/lib/account/export-handler.test.ts`: opens the archive through its directory, checks every checksum, and refuses other sites and visitors.
- `scripts/verify-download-data-live.mjs`: downloads through the page, opens the ZIP with a normal unzip program, compares the proof file byte for byte
  and checks that nothing of another student is inside. It fails when a new table with student data is neither exported nor listed with a reason.
