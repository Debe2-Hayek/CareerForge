# Design system

One look for every page, in both themes. This page says which parts exist, so a new page does not invent its own.

## Built with

| Part | Used for | Where |
|---|---|---|
| Tailwind CSS 4 | small layout utilities | `src/app/globals.css`, `postcss.config.mjs` |
| shadcn/ui on Radix | menus, dropdown lists, save messages, loading shapes | `src/components/ui/` |
| Motion | lists that change, panels that open | `src/components/ui/motion.tsx` (features load only when needed) |
| Our own CSS | colour, type, cards, page layouts | `src/app/calm.css` first, then `account.css` and CSS modules |

We kept our own CSS because most of the app existed before shadcn/ui. The shared parts were replaced; page layouts were not rewritten in utilities.

## Colours

Use the names, not hex values. Each has a dark and a light version.

| Name | Meaning |
|---|---|
| `--paper` | the page |
| `--plane` | a card on the page |
| `--inset` | a part on a card |
| `--ink`, `--muted` | text, quieter text |
| `--line` | a thin divider |
| `--green` with `--accent-ink` | the one main action, or the selected item, and the text on it |
| `--field-bg`, `--field-line`, `--field-danger` | form fields and errors |

The accent is lime in the dark theme and black in the light theme. A plain hex colour is converted for the light theme by `postcss/light-theme.cjs`.

## Rules

1. One main button per view. Other actions are soft buttons (`button soft`) or text buttons.
2. Cards have no outline. A part on a card uses `--inset`, never another outline.
3. Buttons are pills. Cards have a radius of 24 to 32 px, parts on a card 14 to 20 px.
4. Main controls are 44 px high or more. Text is 13 px or more, except inside illustrations, tick marks and the printed CV.
5. Icons come from `AppIcon`: one family, Phosphor (MIT). Two tones for things, one strong line for small actions. Never type an arrow, tick or emoji as an icon; only the printed CV keeps a typed tick, so it survives copying. To add an icon, add a line in `scripts/build-icons.mjs` and run it.
6. An empty page uses `EmptyStart`: what the page does, three steps, one button.
7. State is never shown by colour alone.
8. The motion switch in the app controls the background only. "Reduce motion" in the operating system stops the rest.

## Checking a page

Look at it in dark and light at 1280 and 390 px. Then check accessibility (axe), sideways scrolling at 1920, 1024, 768, 390 and 320 px,
the browser console, and the signed-in test of that page (`scripts/verify-*-live.mjs`, on the development database only).

## Questions an instructor may ask

1. **Why shadcn/ui and not a full component library?** Its components are copied into our code, so we can change them and we ship only what we use.
   Radix handles the keyboard and screen reader behaviour of menus and lists, which is hard to write correctly.
2. **Why two kinds of CSS?** Tailwind suits small layout; the page designs need named colours that change with the theme. Rewriting working pages in
   utilities would add risk without changing what a student sees.
3. **How do you know the two themes are readable?** An automatic check measures text contrast on every signed-in page in both themes.
