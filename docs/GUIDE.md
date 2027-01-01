# The guide (robot, chat and tour)

A small robot in the corner of the signed-in pages. Its chat does three things:

1. **Explains:** every student page and its parts, and answers questions about the site. "Show me" goes to the right page and puts a bright ring around the exact place.
2. **Does tasks:** looks things up at once, and prepares changes that are saved only after **Confirm**. **Undo** takes them back. The full list is below.
3. **Shows around:** the tour with six stops.

It is the door to the [AI assistant](ASSISTANT.md), not a second one: same sources, same saved chats, same daily limit.

## What it can do

| Say | What happens |
|---|---|
| "Change my city to Tripoli" | Shows the old and new text. **Edit** corrects it, **Confirm** saves it |
| "Write a better headline", "improve my about text" | The AI writes it, code checks it, the student edits and confirms |
| "Make my profile better" | The profile's own score, what to do next in order, and a better headline and about text to confirm. "Is my profile good?" gives the list without using AI |
| "Fill my profile with me" | Asks for one empty field at a time. "Skip" and "stop" work at any time |
| "Add my job as a barista at Cafe Younes from June 2023 to August 2024" | Prepares the record with its months, also for degrees |
| "Add SQL to my skills", "remove Java from my skills" | Changes the skills |
| "I applied to the Cedar job", "I got an interview at Cedar" | Changes the status in the student's own tracker |
| "Prepare me for the Cedar job" | Match, what to show, what is missing, then the Application agent for the CV text and letter |
| "Help me become a data analyst" | One plan: score, first topics, roadmap, skill checks, real open jobs |
| "Find marketing internships in Lebanon", "save the first one", "what am I missing?", "start the frontend roadmap", "mark HTML as done" | As before |

The clock at the top of the chat lists the **past chats**: open one to go on with it, or delete it.

## How a message is answered

The first step that fits answers. Only the last one uses AI.

| Step | Example | Where |
|---|---|---|
| The open page | "what is this?" | `src/lib/help/pages.ts` |
| A task | "add React to my skills" | `src/lib/assistant/tasks.ts` |
| A fixed answer | "how do I download my CV" | `src/lib/help/answers.ts`, `match.ts` |
| Asks back when two answers are close | "Which of these do you mean?" | `match.ts` |
| The AI, with the page's text and the nearest fixed answers as sources | "how do I explain a gap in my studies" | `src/lib/assistant/handlers.ts` |

Under every fixed answer there is "Not what you meant? Ask the AI".

## Why the site answers are not written by AI

They must be exact. The texts are fixed, approved by the owner, instant and free. Tests check that every student page has help, that every button
name exists in the pages, and that numbers match the code. A browser test visits every page and points at every part.

## Tasks are safe by design

- **A look-up happens at once. A change is only prepared.** The student reads it and presses Confirm.
- **No new power.** Confirm calls the same function as the normal button on the page, with the student's own session. The same checks and database rules apply.
- **The AI cannot change anything.** It may name a task from a fixed list. That goes through the same checks and still needs Confirm.
- **Not possible, on purpose:** applying, publishing, deleting, changing a password, marking a skill as verified. The robot says where the student can do it.
- **Text by the AI is checked by code** (`src/lib/assistant/writing.ts`, the same fact check as the Application agent). A sentence with a skill, number, employer, praise or result that is in neither the profile nor the student's messages is left out, and the robot says so. A job, school, city or name must be in the student's own words.
- **Advice about the profile is not guessed** (`src/lib/assistant/review.ts`). It comes from the same score as on My profile. The AI only writes the texts; its own advice is not shown.
- **Nothing is overwritten unseen.** If a field changed on another device after the card was made, Confirm refuses and asks to start again.
- **Undo is careful:** it keeps words or records the student edited since, and never removes learning progress made since, or a job whose status has moved on. It does not overwrite unsaved edits in the profile form.

## Measured

Two sets of questions, written before the first result (`src/lib/help/questions.ts`). The check set was not used for tuning.

| First result on the 50 check questions | |
|---|---|
| Right answer at once | 14 |
| Right answer among the choices | 14 |
| Passed to the AI together with the right text | 14, and 18 after giving it six texts instead of three |
| Not reached | 8, then 4 |
| **Wrong answer** | **0** |

The wordings that were missed were then added, so today's higher result on this set is a fitted one, not a prediction.
Of 35 career, learning and small-talk messages, none gets a fixed answer; for 4 the robot asks back first.

### With the real AI (31 December 2026)

40 made-up student questions went through the real assistant (`scripts/measure-assistant-answers.ts`), and the answers were read one by one, not
scored by a program. Answers took about 1 to 3 seconds. The first round showed mistakes that no test with a stand-in could show, and each is fixed:

| Seen | Fix |
|---|---|
| A question about DNS ended with an offer to mark DNS as done | A task is dropped when the student's words do not ask for it (`tasksFromAi`, with a test) |
| "Am I ready to apply?" and "is my CV good?" got a fixed text about the page | Questions about the person go to the AI |
| "I can't add skills" above the button that adds the skill | Clearer rule in the prompt |
| It promised that a certificate in Arabic is accepted | It must say that it is not sure when our texts do not say it |
| It refused to write a short text about the student | It writes a draft from known facts |

The 18 questions around these fixes were asked again and improved. It can still be imprecise: once it called a skill self-declared that is not on the profile.

On 1 January 2027, 12 more questions tried the new tasks. Five gave the right card at once, one was refused correctly and one got advice. The rest are now tests in `fields.test.ts`: "add this" landed
inside a school's name, "make it shorter" came back without a card, and "Cedar wants to interview me", "my dream is working as a data analyst" and "get my cv ready for Cedar" got advice instead of the task.

## Where things are

| What | Where |
|---|---|
| Help texts and what each part points at | `src/lib/help/pages.ts`, `answers.ts` |
| Finding a part on the page, the ring | `src/lib/help/find-part.ts`, `src/components/guide-point.tsx` |
| The chat, kept while the student changes page | `src/components/robot-chat.tsx`, `robot-chat-store.ts` |
| Answers, Confirm card, found jobs (also used by the assistant's page) | `src/components/assistant-parts.tsx` |
| Reading fields, jobs and degrees from a sentence, the guided questions | `src/lib/assistant/fields.ts` |
| Past chats in the robot | `src/components/robot-past-chats.tsx` |
| Saving and undoing a change | `src/components/task-run.ts` |
| Tour texts and card position | `src/lib/guide.ts` |
| Styles and motion | `src/app/guide.css` |

## How it behaves

- It never opens by itself. The tour is offered once, on Overview or My profile.
- A student can hide it for this visit, with Undo right after. It is back at the next visit. The menu under the student's name ("Show the guide") and Ctrl K bring it back sooner.
- The talk stays while the student changes page, for this browser tab. Signing out removes it from the browser. It is also saved to the account, like every chat.
- "Show me" closes the chat, so the page is free. A dot on the robot shows that the talk is waiting.
- If a part is not there yet, the robot says when it can be seen, for example "once you saved a job".
- It is not shown to visitors or administrators, or on the AI assistant page, which gives the same answers.
- All its motion stops with the background-motion button and with the device's reduced-motion setting.

## Instructor questions

1. **Is the robot an AI agent?** It works in steps like one: understands a request, looks things up, prepares changes, and reports. Every change needs the student's Confirm. Simple requests are understood by rules, other wordings by the AI.
2. **Why not let the AI do everything?** Rules are exact, instant and free for clear requests. AI is used where rules cannot help.
3. **What if someone hides an instruction in a job text?** The worst it can do is make the AI suggest one of the tasks above, which the student sees and must confirm.
4. **How do you know the explanations stay correct?** The tests above fail when a page, a button name or a number changes.
5. **Can someone use it with a keyboard or a screen reader?** Yes. New answers are announced, Escape closes the chat, and "Show me" moves the focus to the part it points at.

## Good to know

- The texts and the understood requests are in English, like the rest of the site.
