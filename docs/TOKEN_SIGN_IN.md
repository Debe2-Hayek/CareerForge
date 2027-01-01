# Token sign-in

The website keeps a student signed in with a cookie. A phone app has no browser cookie, so it signs in with tokens. Both use the
same API, the same accounts and the same access rules.

## How an app uses it

| Step | Request | Answer |
|---|---|---|
| Sign in | `POST /api/v1/auth/token` with `{ "grant": "password", "email", "password" }` | `{ "session": { accessToken, refreshToken, expiresAt, email } }` |
| Use the API | Any `/api/v1/…` request with the header `Authorization: Bearer <accessToken>` | The same answer as on the website |
| Renew | `POST /api/v1/auth/token` with `{ "grant": "refresh", "refreshToken" }` | A new `session`; the old refresh token is used up |
| Sign out | `POST /api/v1/auth/logout` with the same header | The session ends on the server |

`expiresAt` is in seconds. Renew shortly before it, or after a 401 answer.

| Answer | Meaning for the app |
|---|---|
| 401 `INVALID_CREDENTIALS` | Wrong email or password |
| 403 `EMAIL_NOT_CONFIRMED` | The student must confirm their email first |
| 401 `SESSION_ENDED` | Show the sign-in page |
| 401 on any other route | Renew once, then repeat the request |
| 429 with `Retry-After` | Wait that many seconds |
| 503 | A problem on our side: keep the student signed in and offer "Try again" |

## How it works
`createClient()` in `src/lib/supabase/server.ts` is the one place where a request gets its identity. If the request has a Bearer
header, `src/lib/supabase/bearer.ts` makes a database client that acts with that token. Otherwise the cookie is used, as before.
The routes do not know the difference, so nothing had to be written twice.

Rules that hold for every token request:
- Supabase Auth checks the token each time. A token that was signed out stops working at once on our API, not when it expires.
- Row Level Security applies exactly as on the website.
- The token decides alone. A bad token gives 401, even if a valid cookie is sent too.
- No cookie is read, renewed or set.
- An expired token on the job search also gives 401. Otherwise the app would silently show a visitor's list without matches.

## Decisions
- **Browsers are refused on `/auth/token`.** The website's cookie is hidden from page code. If a page could ask for a token, smuggled
  code could carry a session away. Browsers always send `Origin` or `Sec-Fetch-Site` with such a request; apps do not.
- **Our route instead of Supabase directly.** Sign-in keeps the same limit as the website (10 tries in 10 minutes per email, counted
  together per server), and the app knows one address only.
- **The password cannot be changed with a token.** That needs the email link, so a stolen token cannot take over an account.
- **No new table and no new secret.** Supabase Auth already stores and rotates the sessions.

## Supabase setting
Authentication, Sessions: "Detect and revoke potentially compromised refresh tokens" should be **on** in both projects. It ends a session
as soon as somebody uses an old refresh token. The live check prints whether it is on. On 1 January 2027 it was off in development;
the live project has not been checked.

## Tests
- `src/lib/supabase/bearer.test.ts`, `src/lib/account/token-handlers.test.ts`: the rules above, without a network.
- `scripts/verify-token-sign-in-live.mjs` (development only): two students, no browser. Compares 18 routes with the website's answers,
  tries bad tokens beside a good cookie, another student's data, renewal, sign-out and a stolen refresh token.

## Questions an instructor may ask
- **Why two tokens?** The access token is sent with every request, so it lives for a short time. The refresh token is sent only to renew.
- **What if somebody steals the refresh token?** Each one is replaced when it is used, and an old one is refused (Auth forgives only a repeat
  of the very last one, in case the answer got lost). Signing out ends the session for the thief too. If the Supabase setting below is on,
  using an old one also ends the whole session by itself.
- **Why does this not open the door to cross-site requests?** A foreign page cannot add this header without our permission (CORS),
  and the API gives none. Browsers never add it by themselves, unlike a cookie.
- **Where will the app keep the tokens?** In the phone's encrypted storage (Keychain on iPhone, Keystore on Android), never in plain files.
