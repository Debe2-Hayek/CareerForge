# Instructor questions: skill checks, badges and career scoring

Short answers to say out loud, each with the place in the code that proves it. Questions for the other tools are listed at the end.

## Skill checks

A check has 5 questions with 3 options. 4 correct answers pass and make the skill "Verified".

1. **Who writes the questions? Can the AI publish a wrong one?**
   AI can draft them, or an admin writes them. Only an admin can publish. Code first blocks missing, repeated or duplicate
   options and questions, but it cannot know whether an answer is true. That is the admin's job.
   *Proof: `reviewDraft` in `src/lib/skill-check-drafts.ts`, `publish_skill_check_draft` in the database.*
2. **Can a student find the answers in the browser?**
   No. The browser receives questions and options only. The answers stay in a private part of the database, and grading happens there.
   *Proof: `skill_check_attempt_payload` and `submit_untimed_skill_check` in migration `202611260002`.*
3. **Can a student write a pass into the database?**
   No. Students may only read their own results. Only the grading function adds one.
   *Proof: the rights on `skill_check_attempts` in migration `202610230001`.*
4. **The report asks for a time limit. Why is there none?**
   A clock measures speed and is unfair to some students. We replaced it on purpose with a new question and option order each time,
   and a 24-hour wait after a failed attempt.
5. **What is the chance of passing by guessing?**
   4.5% per attempt: with 3 options, 4 or 5 right out of 5 is 11 chances in 243. Someone who guesses every day for a month would
   pass about 3 times in 4. The daily wait slows guessing but does not stop it. *This is the weakest point; see question 6.*
6. **What is the biggest weakness, and how would you fix it?**
   Nobody watches the student, so answers can still be looked up during a check. Sharing them is harder now: React, SQL, JavaScript, Python, HTML
   and CSS each have 20 questions, every attempt gets one from each of five topics, and new attempts prefer questions the student has not seen. Ending an attempt
   early gives the same five again. "Verified" means "passed our check", not "is an expert".
   *Proof: `pick_skill_questions` in migration `202612270007`.*
7. **This repository is public. Can a student read the answers in it?**
   Not of the current questions. The first ten questions were written in a migration, so we replaced them. The new ones are loaded into the database
   from a private file. *Proof: `scripts/load-skill-pool.mjs` refuses to write its output outside the private folder.*
8. **What happens if the connection drops while sending?**
   Sending again returns the same result. An attempt is never graded twice.

## Trust badges

| Badge | Who stands behind it |
|---|---|
| Self-declared | Only the student |
| Proof submitted | Nobody yet: a file is waiting |
| Reviewed | An admin compared the file with the claim |
| Verified | CareerForge itself: a passed skill check |
| Not accepted | An admin refused it and gave a reason |
| Changed since proof | The student edited the record, so the old proof no longer counts |

1. **Why are "Reviewed" and "Verified" different?**
   A person looking at a diploma can be fooled by a good fake. We only say "Verified" for something we tested ourselves.
2. **Can a student get a badge and then change the record?**
   Not for a degree, a job or a language. Proof belongs to one exact version. Change the university and the badge becomes
   "Changed since proof". *Proof: `source_revision` in `src/lib/claims/model.ts`.*
3. **Can an admin approve their own diploma?**
   No. The database refuses it, not only the page. *Proof: `review_claim` in migration `202611240003`.*
4. **Does the AI decide whether a proof is real?**
   No. It reads the name, issuer and dates. Code compares them with the claim, and a person decides.
5. **How do you catch a copied or edited certificate?**
   Files are compared across accounts: the same file, the same text, the same certificate number, or a nearly identical picture.
   A match is a warning, because two real diplomas from one university can look alike.
6. **Can a visitor see private files?**
   No. Sharing is off at first. When it is on, the public page shows only checked facts, never files, emails or unchecked claims.
   *Proof: `get_trust_page` in migration `202611250004`.*
7. **What can still go wrong?**
   A new, well-made fake that nobody used before can pass a human review. Only the issuer can rule that out. Today only Coursera
   course certificates are checked with the issuer automatically.

## Career scoring

The score compares a profile with a career's roadmap. Each Critical topic weighs 3 and each Important topic 2. Optional ones never count.

| Evidence for a topic | Counts as |
|---|---|
| Passed check or reviewed proof | 100% |
| Skill typed on the profile | 80% |
| Marked as learned on a roadmap | 70% |
| In progress | 30% |
| Nothing | 0% |

**Example.** A career has 3 Critical and 2 Important topics, so 3 × 3 + 2 × 2 = 13 points. HTML is verified (3), CSS is typed on the
profile (2.4), JavaScript is marked as learned (2.1), React is in progress (0.6) and Docker is missing (0). That is 8.1 of 13: **62%**.
The test "evidence strength" checks exactly this case.

1. **Is the score made by AI?**
   No. It is plain code, so the same profile always gives the same score. AI can only explain it, and code removes any topic
   or number it invents. *Proof: `analyseCareer` in `src/lib/career-analysis/score.ts`, `guardCareer` in `explain.ts`.*
2. **Who decides what is Critical?**
   Our own career roadmaps. Core topics in the first half are Critical because later topics build on them. The rest of the core is Important.
3. **Why 3 and 2, and why 80%?**
   We chose them; they are not measured from hiring data. So we tested whether they matter: on 600 made-up profiles, weights of 1 to 1,
   2 to 1 or 4 to 1, and counting a typed skill as 50% or 100%, kept the same first career in 93% to 100% of cases. It was still in the top
   three in at least 99%.
4. **Can a student cheat by typing every skill?**
   Partly. A profile that lists every topic without proof stops at 80%, and each topic is shown as self-declared. The label "Ready to apply"
   needs three proven skills. Without them a high score says "Strong on paper". *Proof: `careerLabel` in `score.ts`.*
5. **Why does a typed skill count more than a topic marked as learned?**
   A profile skill also goes on the CV, so the student claims it in front of employers. Both are the student's own word, so the difference is small.
6. **How does it know that Next.js includes React?**
   From a short list a person reviewed. A language model suggested pairs, and we kept only the true ones, because it also put Java
   next to Salesforce. *Proof: `src/data/skill-relations.ts`.*
7. **Does 62% mean a 62% chance of getting the job?**
   No. It is the share of the roadmap that is covered. We have no hiring results, so we never call it a chance.
8. **Does the order of the skills change the score?**
   No. The best proof for each topic counts. We found and fixed a mistake here on 27 December 2026, and a test now covers it.

## Questions for the other tools

[Academic planner](ACADEMIC_PLANNER.md) · [Graduation simulator](GRADUATION_SIMULATOR.md) · [Application insights](APPLICATION_INSIGHTS.md) ·
[Application agent](APPLICATION_AGENT.md) · [AI assistant](ASSISTANT.md) · [Guide](GUIDE.md) · [Project ideas](PROJECT_IDEAS.md) · [Design system](DESIGN_SYSTEM.md)
