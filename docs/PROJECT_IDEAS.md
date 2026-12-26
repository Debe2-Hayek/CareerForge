# Project ideas

Recommends projects that practise **several of a student's skill gaps at once**, and says why
(report module M5, FR-5.3). It sits at the top of `/learning-roadmap/projects`; the full library of
briefs and tutorials stays below it.

## User journey

1. The page picks a target career: the one chosen in the form (`?career=<id>`), else the career
   roadmap used most recently, else the closest match in the career analysis. The heading says which.
2. Up to three projects are shown, easiest first. Each lists the gaps it practises, with links to
   those topics, and a sentence such as "Practises 6 of your gaps at once: 5 Critical, 1 Important."
3. "See the brief" opens the existing project panel, where the student starts it, adds a public link
   and marks it as built. A started project then moves to the front; a finished one is not offered
   again and its topics are not counted as gaps here.

With no skills and no progress there is nothing to base a pick on, so the page asks for a career.
Searching or filtering hides the picks. If the analysis cannot load, the library still works.

## How a project is chosen

Everything is in `src/lib/project-ideas/recommend.ts`. It is plain code, with no AI.

1. **Gaps** are the Critical and Important topics of the career analysis with no evidence, or still
   being learned.
2. **What a project practises** is a written list, one line per project, in
   `src/data/roadmaps/project-topics.ts`. It covers all projects of the 39 career roadmaps. A wrong
   topic, project or duplicate line stops the app from loading.
3. **Value** of a project = the sum over its gaps of `weight x openness`, then `x level fit`, then
   `x 0.6` if the project belongs to another career.
   - weight: Critical 3, Important 2
   - openness: not started 1, being learned 0.7
   - level fit: 1 at the student's level, lower for easier or harder ones. The level follows the
     career match: under 25% beginner, under 50% intermediate, otherwise advanced.
4. **Greedy choice**: take the best project, remove the gaps it covers, and repeat up to three times.
   A pick needs at least two new gaps, or three if it comes from another career. A borrowed project
   counts only through topics that are the same in both roadmaps.

The weights are design choices, not values learned from data.

## Limits

- The topic lists were written for this project and have not been reviewed by an outside expert.
- "Practises" means the project uses the topic. Only a skill check verifies a skill.
- Greedy choice is simple and explainable, but it does not guarantee the best possible set of three.
- Projects from the 60 skill roadmaps and the outside tutorials are in the library, not in the picks.
- Nothing new is stored: picks are worked out on each visit from existing profile and progress data.

## Tests

`src/lib/project-ideas/recommend.test.ts` checks that every career project has a topic list, that
every named gap is a real gap for all 39 careers, the minimum number of gaps, that known skills are
never named, started and finished projects, level fit and the choice of career. The signed-in live
test (`scripts/verify-learning-live.mjs`) checks the page itself.

## Instructor questions

- **Why not use AI?** The report asks for a reason with each project. Fixed rules give the same answer
  every time, cost nothing, and each reason can be traced to a gap.
- **Why a written list instead of matching words?** We tried matching words first. General words such
  as "Data" or "Security" linked projects to unrelated topics, which made the reasons false.
- **What kind of algorithm is it?** Greedy weighted maximum coverage. Finding the best set is NP-hard
  in general; greedy choice is the standard simple approximation.
- **How is another student's data kept out?** The page reads through the signed-in user's own database
  session, so row level security applies. There is no new table or endpoint.
