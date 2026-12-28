# Privacy page

`/privacy` (`src/app/privacy/page.tsx`) describes what the code does. When one of these changes, change the page and its date in the same pull request.

| Statement on the page | Where the code proves it |
|---|---|
| Students see only their own data | Row rules in `supabase/migrations`, tested by `scripts/test-rls.mjs` |
| Reviewers can open proof files | Storage rule `claim_evidence_files_owner_or_admin_select`, migration `202611240003` |
| A sent file cannot be removed by the student | Storage rule `claim_evidence_files_owner_delete_unreferenced`, same migration |
| The download holds everything kept about a person | `export_my_data()`, migration `202612280001`; `scripts/verify-download-data-live.mjs` fails if a new table is forgotten |
| Deleting an account removes rows, files and links | Migration `202612270009`, proven by `scripts/verify-delete-account-live.mjs` |
| Files are compared across accounts | `careerforge_evidence_matches`, migration `202611250001` |
| A reviewer may let the AI read a proof (picture, or PDF text) | `runEvidenceCheck` in `src/lib/claims/server.ts` |
| A CV file is read in memory and not kept | `src/lib/ai/document-text.ts` |
| Only hosts that do not store or train | `data_collection: "deny"` in `src/lib/ai/provider.ts` |
| AI answers: 30 days, removed on the next AI use | `reserve_ai_run`, migration `202611240001` |
| Passwords are checked with five characters of a hash | `src/lib/account`, request to `api.pwnedpasswords.com/range/` |
| Checked facts page: no files, no email | `careerforge_confirmed_facts`, migration `202611250004` |
| Certificate shows the name only with consent | `show_name` in migration `202611250005` |
| Fault reports hold no typed text | `diagnosticSignalSchema` in `src/lib/product-signals.ts` |
| Servers in Frankfurt | `regions` in `vercel.json`; the live Supabase project is in `eu-central-1` |

## Contact address

Set `NEXT_PUBLIC_CONTACT_EMAIL` in Vercel and deploy again. Until then the page has no contact section. The address is public, so use one made for
the project and not a personal one. It is not written in this repository.

## Deleting an account by hand

Students use `/account/delete` ([DELETE_ACCOUNT.md](DELETE_ACCOUNT.md)). For an administrator, or on request: remove the person's folder in the private
`claim-evidence` storage first, then the user in Supabase Auth. Their rows are deleted with the account; the files are not.

The page is a plain description, not legal advice.
