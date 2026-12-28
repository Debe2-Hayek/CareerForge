# The guide (robot and tour)

A small robot in the corner of the signed-in pages. It offers three things:

1. **Show me around:** a tour with six stops (My profile, Career analysis, Learning roadmap, Skill checks, CV & Portfolio, Find opportunities).
2. **Explain this page:** what the page does, where to start and one tip. On Overview and the six tour pages.
3. **Ask a question:** opens the [AI assistant](ASSISTANT.md).

## Where things are

| What | Where |
|---|---|
| All texts, the stops, and where the card goes | `src/lib/guide.ts` |
| The robot drawing | `src/components/guide-robot.tsx` |
| Robot button, panel and tour | `src/components/guide.tsx` |
| Styles and motion | `src/app/guide.css` |
| What a stop points at | `data-guide="…"` on the part of the page |

To change a text, edit `src/lib/guide.ts`. To move a stop, move its `data-guide` mark. A test fails if a mark is missing.

## How it behaves

- It is offered once, on Overview or My profile, and never starts by itself.
- A student can hide it. Searching for "guide" (Ctrl K) brings it back.
- Each page draws its own frame, so the place in the tour is kept in the browser tab. A refresh continues at the same stop.
- Escape, "Skip tour" and the browser's Back button end it. Unsaved profile changes are asked about first.
- "Offered" and "hidden" are kept in this browser, not in the account. On a new device the tour is offered again.
- If the part a stop points at is not there after 1.5 seconds, the card is shown in the middle. The guide keeps looking, and highlights the part as soon as it appears.
- Pages have extra room at the bottom while the robot is there, so it never covers the last button.
- It is not shown to visitors or administrators, or on the AI assistant page, where it would cover the message box.
- All its motion stops with the background-motion button and with the device's reduced-motion setting.

## The texts also help the assistant

The assistant searches the same texts. Ten questions about the site itself were written before the change
(`site` in `src/lib/assistant/retrieval-questions.ts`):

| Right page in the first five | Before | After |
|---|---|---|
| Questions about the site (10) | 3 | 10 |
| Earlier questions, tuning (24) | 24 | 24 |
| Earlier questions, check (28) | 25 | 25 |

The ten site questions also guided the last changes, so 10 of 10 is a fitted result, not a prediction for new questions.
A page's description and its guide text are compared separately, because one average of both lost an earlier question.
Overview was added to the pages the assistant may link to.

## Instructor questions

1. **Why is the tour not written by AI?** Its facts are fixed, so they should be exact, instant and free. An AI could describe a button that does not exist. AI is used for open questions.
2. **How do you know the tour stays correct?** `src/lib/guide.test.ts` checks that every page is available, every highlighted part exists, and quoted button names and numbers match the code. `scripts/verify-guide-live.mjs` walks through the whole tour in a browser.
3. **Can someone use it with a keyboard or a screen reader?** Yes. The tour is a native dialog: focus stays inside, the title and text are its name and description, Escape closes it, and focus returns to the robot.
4. **Is the robot an AI agent?** No. It is a guided help tool that leads to the AI assistant.

## Limits

- English only, like the rest of the site.
- A signed-in student sees it; a visitor on the homepage does not.
