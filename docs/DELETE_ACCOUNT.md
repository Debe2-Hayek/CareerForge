# Delete my account

`/account/delete` removes a student's account and everything CareerForge holds about them.

## How it works

1. The student enters their password and types DELETE. The server checks the password with Supabase Auth and gets a new, short session.
2. `begin_account_deletion()` withdraws their proof records and badges, and lists their files.
3. The server removes the files through the Storage API. The database does not allow deleting stored files with SQL.
4. `finish_account_deletion()` refuses while a file remains, then deletes the user. All other tables follow by cascade.
5. The browser is signed out, forgets what it kept for the account, and shows `/goodbye`.

If a step fails, the account stays and the student is told to try again. Running it again is safe.

## Decisions

| Question | Answer |
|---|---|
| Why does the database check the password time itself? | Anyone with an open session could call the function directly. It reads the sign-in time from the signed token and accepts five minutes. |
| Why no master key on the server? | The two functions act only on the person who calls them. A master key could delete anyone if it leaked. |
| Why are badges removed before the files? | Otherwise a student could erase a proof file and keep the badge it earned. |
| Why empty the reviewers' saved AI answers? | They can repeat what a proof says and do not name the student. They only avoid a second request, so emptying them loses nothing. |
| Why can administrators not use it? | The project would be left without anyone to review proof. |
| Can an old sign-in still write? | A token lives up to an hour after deletion. Rows fail because the user is gone, and the storage rule now asks for an existing account. |

## What stays

Copies other people saved, applications sent on other websites, and the technical logs of Supabase and Vercel, which they keep for a limited time.

## Tests

- `src/lib/account/delete-handler.test.ts`: order of steps, refusals and honest messages.
- `scripts/verify-delete-account-live.mjs`: a temporary student with a real file deletes themself in a browser. The test then searches every table, the
  sign-in tables and the file storage for their id, email and name, and checks that another student is unchanged. A new table is covered by itself.
