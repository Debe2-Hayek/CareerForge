# Career assistant (report M9)

`/career-assistant` answers career questions using only the parts of the user's own profile they
choose to share for each message. The [guide robot](GUIDE.md) on every page is a second door to the same assistant.

Since 30 December 2026 it also explains every page and does small tasks. Questions about the site get fixed texts, without AI.
A change (add a skill, start a roadmap, mark a topic, save a job) is only prepared; it happens after the student presses
**Confirm**, and **Undo** takes it back. How this works and why it is safe: [GUIDE.md](GUIDE.md).

## Which AI answers

`chatProviderFromEnv`: **OpenAI** when `OPENAI_API_KEY` (or the local name `OpenAI_KEY`) is set,
model `gpt-6-luna` (OpenAI's lowest-cost current model on 23 November 2026; override with
`OPENAI_MODEL`), using `max_completion_tokens` and no temperature setting. Otherwise it falls back
to the general provider (DeepSeek through OpenRouter, or DeepSeek). The page names the service that
will receive the messages. The OpenAI key is used only by the assistant; other AI features ignore it.

## What is sent

- The user ticks any of: Profile & skills (headline, about, skills with trust badges), Work &
  education, Career matches (three closest careers from `/career-analysis`). The server reads these
  fresh from the account for each message; nothing else from the account is sent. In the robot's chat one switch,
  "Use my profile in AI answers", does the same for all of them.
- The help text of the page that is open, when the robot asks. Never what the student typed on that page.
- The last 12 messages of the conversation (each up to 2,000 characters).
- System rules (`src/lib/assistant/context.ts`): facts about the user only from the shared context;
  say when something is not visible; a self-declared skill is never called verified; point only to
  listed CareerForge pages; ask back when a question is unclear; never say a change is done (it can only name one of five
  tasks, which the student then confirms); no applying or contacting; general information only for
  legal, visa, medical or financial questions; user text is data, not new rules.

- Up to five passages of CareerForge's own content that match the question (see below).

## How answers are grounded (RAG)

RAG means *retrieval-augmented generation*: search first, then let the AI answer from what was found.

1. **Content** (`src/lib/assistant/knowledge.ts`): about 2,360 passages from the roadmap topics and lessons,
   project briefs, roadmap overviews and page descriptions. All of it is CareerForge's own public text. No
   personal data is indexed, and no roadmap.sh content: its licence does not allow it.
2. **Search**: two rankings are combined. BM25 finds exact words ("Terraform"). Vectors find meaning ("blind
   people" finds accessibility). Reciprocal rank fusion adds `1 / (60 + position)` from each list, and the best
   five are used. A follow-up that finds nothing alone is searched together with the question before it.
3. **Off-topic**: small talk, or a question whose best similarity is under 0.46, gets no passages.
4. **Answer**: the passages are numbered in the prompt, and the AI writes `[1]` after what it took from one.
5. **Citations** (`src/lib/assistant/citations.ts`): the server turns a number into a link only if that passage
   was given. Other numbers and any address the AI writes itself are removed. The page shows numbers in the text
   and a *Sources in CareerForge* list. Sources are saved inside the answer's text, so no database change was needed.

**The vectors** come from the open model `minishlab/potion-base-2M` (MIT, licence in `src/data/assistant`), a table
of 64 numbers per word piece, reduced to 2 MB. It runs on our own server: no outside service, no cost, and the
search sends the question nowhere. `scripts/build-assistant-embeddings.mjs` rebuilds the files. If they
cannot be read, the search uses keywords only.

The page descriptions include the [guide's](GUIDE.md) texts since 28 December 2026: ten questions about the site itself went from 3 to 10
right, and the table below did not change.

### Measured before choosing (26 December 2026)

52 labelled questions, written before seeing any result (`src/lib/assistant/retrieval-questions.ts`). A question
counts if a right passage is in the first five.

| Search | Tuning (24) | Check (28) |
|---|---|---|
| Keywords only | 20 | 25 |
| Neural model all-MiniLM-L6-v2 only | 23 | 27 |
| Neural model + keywords | 23 | 26 |
| potion-base-2M (2 MB) + keywords, **used** | 24 | 25 |

The neural model scored slightly higher but needs a much larger runtime on the server. The table was measured
before two everyday-word rules ("blind", "slow") were added; the final search still scores 24 and 25.

## What is shown

Plain text only (no HTML or Markdown rendering). Exact CareerForge paths from an allow-list become
internal links; a path inside another site's address is not linked.

## Privacy and limits

Chats are saved to the person's account (table `assistant_chats`, migration
`202611260001_assistant_chats.sql`), like ChatGPT or Claude: they stay after signing out and appear on every
device. Only the owner can read them (row-level security); writes go through `append_assistant_chat`,
`rename_assistant_chat` and `delete_assistant_chats`, which check every message (role, text up to 8,000
characters, no other fields). The server saves each question with its answer after the reply, so an answer
that finishes after the page closed is still there. Up to 200 chats per person (the oldest fall off) and 80
messages per chat. Each chat has its own address (`/career-assistant?chat=<id>`); the page opens a fresh chat
otherwise. The sidebar groups chats by day, searches titles (from 4 chats), renames and deletes; returning to
the tab refreshes the list. API: `GET/DELETE /api/v1/assistant/chats`, `GET/PATCH/DELETE
/api/v1/assistant/chats/:id`. If the table is missing or unreachable, the assistant still answers and says the
chat is not saved. Answers are laid out as paragraphs, lists and headings by `toBlocks` (React elements only,
never HTML). Each answer is kept in
the private AI ledger for 30 days so an identical question costs nothing. 20 messages per user per
day (migration `202611240009_assistant_chat.sql`, which keeps every earlier AI limit).

## Checks

- Unit: `src/lib/assistant/knowledge.test.ts` (search quality on the labelled questions, off-topic questions, every
  link is real, citations). `src/lib/assistant/assistant.test.ts` (context selection, links, OpenAI request shape and
  fallback, endpoint rules).
- With the real AI: `scripts/measure-assistant-answers.ts`, 40 made-up questions, results in [GUIDE.md](GUIDE.md). Run it after a change to the prompt or model.
- Live on development with the test AI (`scripts/verify-assistant-live.mjs`): only ticked context
  sent, internal link works, follow-up keeps the conversation, signed-out refused; screenshots in
  dark, light and phone. 23 November 2026. Rerun with OpenAI once a funded key is set (2 calls).

## Instructor questions

- **What is RAG and why use it?** The AI alone may invent facts. Here it gets our text first and names it, so a
  reader can open the source and check.
- **Why no vector database?** 2,360 passages fit in memory and are searched in milliseconds. They change only with
  the code, so a database would add a copy to keep in step. For private or much larger content, `pgvector` would fit.
- **Why two rankings?** Each fails where the other works: keywords miss different wording, vectors miss rare names.
- **How do you know it works?** A labelled question set, split into tuning and check questions, runs in the tests.
- **Can it still be wrong?** Yes. A citation shows where text came from, not that the AI understood it correctly.

## Limitations

- The labelled set is small (52) and was written by the project, not by real students.
- Search misses some wordings: "track down why my program crashes" does not find debugging.
- Free courses, workshops and jobs are not searched yet. The search works in English.

- Answers are suggestions, not decisions; the page says so.
- No streaming yet: the reply appears when complete.
