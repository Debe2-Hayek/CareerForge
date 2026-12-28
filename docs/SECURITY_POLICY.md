# The script rule (Content-Security-Policy)

## What it protects against
CareerForge shows text written by people: profiles, portfolios, job adverts, assistant answers. If a mistake ever let such
text into a page as code, that code could act as the signed-in student. React already prevents this. The rule is a second
lock: the browser itself refuses every script that CareerForge did not put there.

## How it works
1. For every visit `src/proxy.ts` makes a random number (a nonce, 144 bits) and writes the rule with it (`src/lib/security-policy.ts`).
2. Next.js reads the rule from the request and puts the number on its own scripts.
3. The browser runs only scripts with that number, what those scripts load themselves (`'strict-dynamic'`), and the small
   theme script in `src/app/layout.tsx`, which is allowed by its fingerprint (sha256).
4. A header sent by a visitor is replaced, so nobody can choose the number.

| Kind | Allowed |
|---|---|
| Scripts | Only as described above; no `onclick="…"` in the page, no code built from text |
| Pictures | CareerForge, pictures made in the browser, and the private file storage (proof files for reviewers) |
| Connections and fonts | CareerForge only |
| Forms | May only be sent to CareerForge |
| Frames and plugins | None; no other site can show CareerForge in a frame |
| Styles | CareerForge and styles inside the page |

Picture files skip the proxy. They get a fixed rule in `next.config.ts` without any scripts, because an SVG opened by itself is a page.

## Decisions
- **One rule for every page, made per visit.** A page prepared ahead of time cannot carry a new number. The root layout
  therefore waits for the visit (`connection()`). On the live site prepared and per-visit pages both started after about 0.3 seconds,
  so a weaker rule for prepared pages was not worth it.
- **The number of jobs on the homepage** is kept for an hour (`src/lib/home-server.ts`). A visitor waits at most one second for it.
- **Styles in the page stay allowed.** Progress bars, charts and the portfolio themes set them in place. A style cannot run code,
  and because pictures and connections are limited, it cannot send data to another site either.
- **Development** also allows code built from text and web sockets, which the development tools need.
- **zod** tries once to build code from text. `src/instrumentation-client.ts` switches that off; checking works the same.

## Adding something later
A new outside service in the browser (a map, a video, an analytics script) is blocked until its address is added to
`src/lib/security-policy.ts`. The browser console names what was blocked.

## Tests
- `src/lib/security-policy.test.ts`: the rule itself, a new number per visit, a visitor's own header is replaced.
- `tests/e2e/security-policy.spec.ts`: the public pages work without a blocked item, and three kinds of smuggled code do not run.

## Questions an instructor may ask
- **Why not `'unsafe-inline'`?** It would allow exactly the scripts the rule should stop.
- **Is this enough against smuggled code?** No single measure is. React escapes text, the server checks input, and the database
  limits every student to their own rows. The rule limits the damage if one of those fails.
