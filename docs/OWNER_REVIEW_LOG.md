# Owner review log

A short, plain-language note for every feature built, so it can be reviewed later and act as a
reminder. Newest first. Each entry: **what** it does, **where** to find it, **how to try** it,
**status**, and **remember** (anything still pending). Technical details live in the linked docs.

Status words: **Live** = on careerforge-phi.vercel.app. **Ready** = built and tested on development,
waiting for its production database step and merge. **Waiting on credits** = works, but its AI
part needs OpenRouter credits before it gives real answers.

**26 December 2026:** the site and its database were paused and are back online. The old shared development database is
replaced by "CareerForge Development", in the same Supabase organisation as the live one. The live database is the one
called "CareerForge Preview" there: do not delete it.

---

## A modern CV, fitted to each job
- **What:** the CV written for a job now uses the International style: one column, one page where possible, the most important first. It shows only the skills that matter for that job. The others are listed under "Left out for this job", and one press puts any of them back. The main CV never changes.
- **When the job does not fit:** CareerForge says so before writing: "This job is not a good fit yet", what the job asks for, a button for jobs that fit, and free ways to learn. "Write it anyway" stays possible.
- **Calmer page:** one sentence says how much of the job you meet, then the CV. Editing and the list of changes are folded away. It says what comes next: download the CV and apply on the employer's page.
- **Stronger, if you want:** add your portfolio link, or skills CareerForge confirmed, with a link where an employer can check them.
- **Also fixed:** some programs lost the letters "fi" and "fl" when reading our PDFs. Company words such as "recruitment" no longer count as skills a computing job asks for, so match scores can change a little.
- **How to try it:** Applications, open a job, "Start writing". Then try a job far from your skills.
- **Status:** Ready. No database step.

## Make my CV from My profile
- **What:** a student writes about themselves once, in My profile. "Make my CV" then opens CV & Portfolio with their own name, studies, jobs, project and skills in place. They choose a style, change any word and download it. No AI is needed.
- **Before:** the two pages did not know each other. A student with no CV described themselves in My profile and then again in the notes of the CV page, next to an example person.
- **Nobody gets lost:** with an empty profile, the CV page says where to start. After the CV is made, it says what would make it stronger, each with a link. A date that was not given is left out, never printed as "not provided".
- **Nothing is lost:** a CV that exists is replaced only after a question, and is kept under Versions first. If it cannot be kept, nothing changes. The live site changes only when the student updates it.
- **How to try it:** My profile, "Make my CV". With a CV already: CV & Portfolio, "...", "Make it again from My profile".
- **Status:** Live (2 January 2027, PR #102). No database step.

## From your CV to My profile, and a clearer start
- **Your CV fills your profile, when you agree:** once a CV is saved in CV & Portfolio, that page and My profile both ask "Add your CV to My profile?". You see each new detail, tick what you want, and press Save. Nothing is saved before that. "Add this CV to My profile" is also in the "..." menu of the CV page.
- **Safe:** details the profile already has are not offered again, and your own words are replaced only if you tick it. Email, phone, links and photo stay in the CV. The example person of the builder can never end up in a profile. No AI is used for this.
- **"Fill in your profile" is new:** one question with three answers (I have a CV, I have no CV yet, I'll type it myself), then three numbered steps. Before, there were two cards side by side with grey buttons that did not say what they were waiting for. The button now always answers, and a line under it says what comes next.
- **How to try it:** open CV & Portfolio with a CV of your own, press "Look and choose". For the other part, open My profile with a new account.
- **Status:** Live (2 January 2027, PR #102). No database step.

## Verify your profile, easy to find
- **What:** three ways that are always visible: "Verify my profile" in the menu under My profile, a "Verify" tab with its count (for example 1/5) on every profile page, and a card at the top of My profile.
- **Before:** it was a small card beside the form, and on a phone at the very bottom of the page.
- **Then to the CV:** the same card leads on to CV & Portfolio and says where it stands: not made yet, draft, or live. "Continue to my CV" also stands at the end of the form.
- **Also:** Details, Education & experience, and Verify are now tabs, like in Applications. The verify page tells a new student what to do in three steps, with buttons. Before, it only said "Nothing to verify yet".
- **How to try it:** sign in and look at the menu, then press Verify on My profile.
- **Status:** Live (2 January 2027, PR #102). No database step.

## How you applied, and this week
- **What:** after "I applied", one question: how did you apply? Six answers: company website, job site, email or WhatsApp, someone I know, a recruiter, my university. One press.
- **How it helps:** My results compares applying through someone with applying on your own, and says so only when the difference is unlikely to be chance.
- **This week:** My jobs says in one sentence what was sent and heard since Monday, and gives one piece of advice from the student's own results. It changes each week.
- **Honest:** with too few applications there is no advice about it, and if applying alone works better, it says that.
- **Older applications:** My results asks for them, two at a time. An answer can always be changed.
- **No AI and no reminder messages:** a study found that reminders added nothing to a good plan. Sources: `docs/APPLICATIONS.md`.
- **Where:** Applications, My jobs and My results, and the page of each job.
- **How to try it:** open a job, press "I already applied", then press how.
- **Remember:** one database step (`202701020002_how_you_applied.sql`) before the merge.
- **Status:** Live since 2 January 2027 (PR #101).

## Add any job
- **What:** keep a job you found anywhere: LinkedIn, DeveLeb, a WhatsApp group, a poster or a friend.
- **How it helps:** paste the text or use a screenshot. CareerForge fills in the title, company, place, skills, last day and where to apply. You only check it. After that it works like every other job: fitted CV, letter, follow-up, results.
- **Honest:** a detail that is not in the text is left empty and marked, never guessed. If the AI is not available, simple rules still read the text.
- **Careful:** it warns when a text asks for money or bank details, when the last day has passed, and when you already have the job.
- **Private:** only the student sees a job they added. It is never in the job search, and administrators do not see it in CareerForge.
- **Links:** Greenhouse, Lever, Ashby and Workable links are enough alone. LinkedIn forbids programs to read its pages, so there the text or a screenshot is needed.
- **Where:** Applications, "Add a job".
- **How to try it:** copy a job from LinkedIn, paste it, check it, press "Save to My jobs".
- **Remember:** one database step (`202701020001_own_jobs.sql`) before the merge. Details and instructor questions: `docs/ADD_A_JOB.md`.
- **Status:** Live since 2 January 2027 (PR #100).

## Applications: one simple place
- **What:** one menu item instead of three. It has two views, "My jobs" and "My results", and every job has its own page.
- **How it helps:** each job stands under what it needs ("Do this next", "To apply", "Waiting for an answer", "Finished") and has one button. The page of a job leads through four steps: Write, Apply, Wait, Answer.
- **Simpler:** "Write my application" replaces the separate agent page. "I applied" and "I got an interview" are buttons. My results starts with one sentence and one piece of advice.
- **Nothing is lost:** your rules, the history, all numbers and the steps of the agent are one press away. Old links still work.
- **Where:** Applications.
- **How to try it:** save a job, open it, press "Start writing", approve, press "I applied", then "I got an interview".
- **Remember:** no database step. Details and instructor questions: `docs/APPLICATIONS.md`.
- **Status:** Live since 2 January 2027 (PR #99).

## The application agent writes your whole CV for a job
- **What:** one button gives you your full CV fitted to the job, a cover letter, and a list of what the job asks for with your evidence.
- **How it works:** a job analyst, a writer, a recruiter, two fact checkers and a CV tailor work one after the other. Each has one task.
- **Honest by design:** it may only reword what your CV already says. A line that fails a check stays as you wrote it.
- **You decide:** every change is shown beside your own line, with "Keep my own line". Your main CV does not change.
- **Where:** Application agent, then "Prepare application".
- **How to try it:** save a job, prepare it, compare the changes, choose a CV style and press "Download PDF".
- **Remember:** no database step. A run uses 6 to 11 of the day's 60 AI steps.
- **Status:** Live since 2 January 2027 (PR #98).

## Token sign-in, the base for the phone app
- **What:** an app can now sign in to CareerForge and use everything the website's server offers, as the same student with the same rights.
- **Why:** the website remembers you with a browser cookie. A phone app has no such cookie, so it gets a short-lived key (a token) instead.
- **Safe by design:** the key works for a limited time and is renewed in the background. Signing out of the app ends it at once and leaves the website signed in. Web pages cannot ask for a key.
- **Where:** nothing changes on the website. Details and instructor questions: `docs/TOKEN_SIGN_IN.md`.
- **How to try it:** the phone app comes next and uses it.
- **Remember:** no database step.
- **Status:** Live since 1 January 2027 (PR #97).

## Stricter computer science filter
- **What:** jobs that only borrow a computer word are left out too, such as "Cloud Kitchen Operations Lead" (a restaurant) or "Revenue Accounting Manager".
- **How it was checked:** every one of the 1,815 live titles was read by the new rules; 34 listings are removed. A few were judgement calls, such as startup co-founder roles.
- **Where:** /jobs.
- **Remember:** no database step. The next job import removes them.
- **Status:** Live since 1 January 2027 (PR #95).

## "Make my profile better" gives a real answer
- **What:** the robot shows your profile score, lists what to do next in order, and writes a better headline and about text for you to confirm.
- **Why:** before, the AI gave general tips and could get a detail wrong. Now the list comes from your profile itself, and the AI only writes the texts.
- **Where:** the robot and the AI assistant. "Make my profile better" is also a button in the robot's first screen.
- **How to try it:** say "make my profile better", or ask "is my profile good?" for the list only, which is free.
- **Improved after a try with the real AI:** the headline names two or three of your real skills, a text that says the same as the old one is not offered, and a full score still names an empty featured project.
- **Remember:** no database step. Writing the texts uses one of the day's AI answers.
- **Status:** Live since 1 January 2027 (PR #94); the improvements follow in a second pull request.

## Computer science jobs only, and five new careers
- **What:** Find opportunities now lists computer science jobs only, in nine fields from web and AI to security and IT support.
  It starts with Lebanon, the region and remote jobs you can do from Lebanon. European on-site jobs are under "Abroad".
- **New jobs:** more employers' own boards, such as Canonical and Supabase, mostly remote and open to Lebanon.
- **New careers:** Software Engineer, Systems Engineer, Robotics Engineer, IT Project Manager and Data Architect. Many open
  jobs had these titles, but Career analysis did not know them.
- **On a busy day:** if sorting jobs for a profile takes over 5 seconds, the page opens with the newest jobs and sorts them as soon as it can.
- **More in Lebanon:** links to DeveLeb, Bayt, HireLebanese and LinkedIn at the end of the jobs page.
- **Where:** /jobs and /career-analysis.
- **How to try it:** open the jobs page, choose a field such as "Cyber security", then "Lebanon" under Where.
- **Details:** [LIVE_JOBS.md](LIVE_JOBS.md).
- **Remember:** needs a live database step, then one import, which removes the other jobs. Saved jobs stay in the tracker.
- **Status:** Live (1 January 2027, PR #93).

## The robot works as an agent: it fills in the profile and more
- **What:** tell the robot what you want and it prepares it: change or write a profile field, fill the whole profile step by step, add a job or degree, remove a skill, update an application, prepare for a job, or plan a career.
- **Also:** past chats open inside the robot (clock button), and a hidden robot comes back by itself at the next visit.
- **Safe:** you see the old and new text, can edit it, and nothing is saved before Confirm. Undo takes it back. Code removes skills, numbers or employers the AI invents. It never applies, publishes or deletes an account.
- **Where:** the robot on every student page. The AI assistant page can do the same.
- **How to try it:** "fill my profile with me", "change my city to Tripoli", "help me become a data analyst".
- **Details:** [GUIDE.md](GUIDE.md).
- **Remember:** no database step. Messy sentences that failed with the real AI on 1 January 2027 are fixed since 1 January 2027 (PR #92).
- **Status:** Live since 31 December 2026 (PR #91).

## Admin pages: careers, skills and free courses
- **What:** an admin can add a career such as Salesforce Developer, and open jobs suggest its skills. They can also change how important a topic is, hide a career, add a skill or spelling, and add or hide free courses.
- **Why:** the report requires it (FR-A.2). All 39 careers were about technology, while the jobs cover 17 fields, so many open jobs had no career. Since then the site is for computer science only.
- **Safe:** the API and the database both check the role, and every change is in the action log. A built-in career can always be put back to its standard.
- **Where:** sign in as admin, "Careers & skills" in the menu.
- **How to try it:** "Add a career", write the job title "robotics engineer", press "Look in the jobs", then "Add the most asked for".
- **Details:** [ADMIN.md](ADMIN.md).
- **Status:** Live (PR #90, 31 December 2026).

## Admin pages: jobs, sources, statistics and an action log
- **What:** an admin can add a real opening or a practice job, edit, hide or delete it, and hide a bad imported job. They can switch a job source off, see how CareerForge is used, and read every admin action.
- **Why:** the report requires it (FR-A.1, FR-A.3 to FR-A.5). Before this, a wrong or unsafe job could only be removed in the database.
- **Safe:** the API and the database both check the role. A job that a student saved cannot be deleted, only hidden. Statistics never show names.
- **Where:** sign in as admin; the four pages are in the menu.
- **How to try it:** Jobs, "Add a job", paste a description. The skills found in it are offered as buttons.
- **Also fixed:** list boxes were empty for a moment while a page loaded, on every page.
- **Details:** [ADMIN.md](ADMIN.md).
- **Status:** Live (PR #89, 31 December 2026).

## The robot is now a chat that explains everything and does small tasks
- **What:** the robot answers in a small chat on every page. "Explain this page" tells what each part is for, and "Show me" goes there and puts a bright ring around it. It can also find jobs, show missing skills, add a skill, start a roadmap, mark a topic or save a job.
- **Safe:** nothing changes before you press Confirm, and Undo takes it back. It never applies, publishes, deletes or gives a Verified badge.
- **Exact:** answers about the site are fixed texts, instant and free. A test points at every part of every page, so a text cannot describe a button that is gone. If a question is unclear it asks back. Other questions go to the AI assistant, with the same daily limit.
- **How to try it:** press the robot, choose "Explain this page", or type "add Python to my skills".
- **Also fixed:** the profile and roadmap pages show a change made elsewhere at once, and never lose unsaved edits because of it.
- **Details:** [GUIDE.md](GUIDE.md).
- **Tested:** also with the real AI, 40 made-up student questions; the mistakes it showed are fixed.
- **Status:** Live (PR #88, 31 December 2026).

## Earlier versions of your CV, and clean printing
- **What:** CareerForge keeps earlier versions of the CV while a student works. They can open one, see what changed since, download it, restore it, name it or delete it. Marking a job as applied also keeps the CV of that moment.
- **Why:** the report requires it (FR-6.6), and an AI rewrite or a mistake no longer costs a student their CV.
- **Safe:** a restore keeps the present CV first, so it can be undone. Only the student sees the versions.
- **Where:** CV & Portfolio, "Versions".
- **Also fixed:** in the dark theme a downloaded CV had a black page around it, "Professional bullet" had no margins, and empty bullets were printed. All three styles now print clean, also on page 2. The site also has a classic tab icon for older browsers.
- **Details:** [CV_VERSIONS.md](CV_VERSIONS.md).
- **Status:** Live (PR #87, 30 December 2026).

## A learning plan by month
- **What:** every roadmap can be shown as a plan by month. Choose the hours you have each week and see what to finish each month and when you are done. Topics already on your profile are left out.
- **Why:** the report requires it (FR-5.1), and a date is easier to work towards than a long list.
- **It adapts:** the plan always starts today. Tick a topic, or miss a week, and the months move by themselves. "Jobs first" puts the topics that current jobs ask for at the top.
- **Where:** Career analysis, "Plan these gaps by month", or any roadmap, "Plan by month".
- **Also fixed:** in "What jobs ask for", Learn beside React and TypeScript opened the JavaScript topic. Each skill now opens its own.
- **Status:** Live (PR #86, 29 December 2026).

## Career analysis shows what jobs ask for
- **What:** for the chosen career, how often each skill appears in the job listings open right now, with the number of jobs and companies behind it. Your own skills are ticked, the others link to where you learn them, and one line names the skill to learn next.
- **Why:** the report requires it (FR-4.3), and it tells students what to learn first from real jobs.
- **Fair numbers:** the same job in ten cities counts once and one company counts at most five times. With fewer than 10 jobs, jobs of a similar career are added and the page says so.
- **Where:** Career analysis, under your chosen career.
- **How to try:** choose DevOps Engineer, then set the place to "Lebanon".
- **Status:** Live (PR #85, 29 December 2026). Checked on the live site: DevOps counts 42 jobs from 37 companies.

## One tool less: Prisma is removed
- **What:** Prisma, a second way to talk to the database, was used for a single check that developers run. That check now uses the same connection as the rest of CareerForge.
- **Why:** 124 fewer packages to download and keep safe, a shorter build, and nothing in the website that expects a database password.
- **What you see:** nothing changes.
- **Status:** Live (PR #84, 29 December 2026).

## The clover is CareerForge's icon
- **What:** your five-leaf clover is now the AI assistant's mark, the logo beside the name, the icon in the browser tab, the icon in the menu, and the logo in the picture shown when a link is shared. An iPhone that saves the site to its home screen shows it too.
- **How:** it is redrawn as a clean shape after your picture, so it stays sharp at every size. It takes CareerForge's main colour: lime in the dark theme, black in the light theme. The browser tab shows the lime clover on a dark tile, so it is visible on any browser.
- **Also fixed:** going back to an open skill check showed question 1 for a moment before the right question. It now opens where you left it.
- **How to try:** open the homepage in the light and the dark theme, then the AI assistant.
- **Remember:** browsers keep the old tab icon for a while; a hard refresh (Ctrl + F5) helps.
- **Status:** Live (PR #83 and, for the colours, PR #84, 29 December 2026).

## Only CareerForge's own scripts can run
- **What:** the browser now refuses every script that CareerForge did not put on the page. If a mistake ever let harmful code slip into a profile or a job advert, it would not run.
- **What you see:** nothing changes. That is the goal.
- **Also:** the number of open jobs on the homepage is still renewed every hour.
- **How to try:** open any page, press F12 and look at the console: there should be no red lines about "Content Security Policy".
- **Remember:** a new outside service, for example a map or a video, must first be added to the list.
- **Status:** Live (PR #83, 28 December 2026). Eight public and 15 signed-in pages were checked on the live site: nothing was blocked.
- **Docs:** [SECURITY_POLICY.md](SECURITY_POLICY.md), with questions an instructor may ask.

## The guide robot and the Jobs page, three problems fixed
- **Slow pages:** the robot looked for the part to highlight for four seconds and then gave up, with only a dark page until then. Now its card appears after 1.5 seconds, and the highlight comes as soon as the page is ready.
- **Covered buttons:** on seven pages the robot sat on top of a button at the very bottom, for example "Analyse this job". Pages now have some room under them.
- **Jobs page:** when the search was slow, the page said it was unavailable after one attempt, and the robot had nothing to show. It now tries a second time.
- **How to try:** open CV analysis on your phone and scroll to the end.
- **Status:** Live (PR #82, 28 December 2026). The whole tour was checked on the live site at phone size.

## Email links that work on any device
- **What:** the emails to confirm an address or reset a password now work in any browser or phone. Before, they only worked in the browser that asked for them.
- **How we found it:** you clicked the reset link in Chrome and got a confusing message. A student who signs up on a laptop and reads email on a phone would have had the same.
- **New page:** the email leads to a page with one button. The link is only used up when the button is pressed, because some mail programs open links by themselves.
- **Also new:** two short, clear emails in the style of CareerForge, and the reset page shows whose password is being changed.
- **How to try:** choose "Forgot your password?", then open the email on your phone.
- **Remember:** older emails keep working the old way.
- **Status:** Live (PR #81 and both emails, 28 December 2026).

## Student testing kit, and a clearer first visit
- **What:** a guide for you, a sheet for each student (four tasks, ten opinion questions, three open ones), a results file that adds itself up, and sign-in cards.
- **Where:** the folder "Student testing kit" on your computer. It holds passwords and results, so it is not on GitHub. The method is in [STUDENT_TESTING.md](STUDENT_TESTING.md).
- **Fixed:** students with an empty profile saw a scattered sentence on Career analysis and CV analysis. It reads as one sentence now.
- **Found, very important:** students outside the team cannot finish signing up on the live site, because it has no mail service of its own. Forgotten passwords had the same problem. You connected a Gmail account the same day, and the first emails arrived.
- **Remember:** the test accounts still have to be created on the live site, and deleted after the tests.
- **Status:** Live (PR #80, 28 December 2026).

## A guide robot that shows students around
- **What:** a small floating robot in the corner. It gives a six-stop tour, explains the page you are on, or opens the AI assistant.
- **Calm by design:** it offers the tour once and never starts it. Students can hide it, and it stands still when motion is off.
- **Not AI, on purpose:** the texts are fixed and approved by you, so they are always right, instant and free.
- **Also better:** the AI assistant now knows these texts. For ten test questions about the site, it found the right page for all ten; before, for three.
- **Where:** bottom right of the pages after signing in. Hidden it? Press Ctrl K and type "guide".
- **How to try:** sign in, click the robot, then "Show me around".
- **Remember:** the browser remembers that the tour was offered, not the account, so a new device offers it again.
- **Details:** [GUIDE.md](GUIDE.md)
- **Status:** Live (PR #79, 28 December 2026).

## Every AI feature tested again with the real AI
- **What:** nine checks on development with the real AI (DeepSeek V4.1 Flash), not the test AI. All pass, and no app bug was found.
- **Covered:** profile fill from a CV, Generate with AI, proof check, skill check drafts, CV vs job, career analysis, the assistant, the Application agent, adapting a project, and project interviews.
- **New:** the first project interview with the real AI, on the public CareerForge repository. It asked four questions about the real code and gave "I am not sure" answers 0 out of 8.
- **Fixed (test only):** the Generate with AI test typed before the page was ready, so its notes were joined to the example notes. It now makes sure only its own notes are in the box.
- **Cost:** less than one cent. The key had about $2.87 left of its $3 limit, which does not reset. The live site uses the same key.
- **Remember:** not tested: good interview answers, a repository with a real ownership code (the test used a word already in the README), the live site, and the 15-step showcase.
- **Status:** Tested on development, 28 December 2026. The test fix is live (PR #78).

## Four new skill checks: JavaScript, Python, HTML and CSS
- **What:** 20 questions each, like React and SQL. A student gets five, one per topic, and needs four right.
- **Why:** "Ready to apply" asks for three proven skills, and only two skills had a check.
- **Where:** Skill checks, and next to these skills on the profile, in jobs and in roadmaps.
- **Remember:** the questions are private. They are in the private folder on your computer, never on GitHub.
- **Status:** Live (PR #78, 28 December 2026).

## Download my data, and interviews that always start
- **What:** one ZIP with everything CareerForge keeps about a student: a page to read, a data file for other programs, and their proof files.
- **Left out on purpose:** the names of reviewers, and questions of an interview not taken yet (otherwise it would be a way to cheat).
- **Fixed:** about 1 in 20 project interviews refused to start and said "not at that step any more". Trying again worked.
- **Where:** My profile, "Download your data" on the right.
- **How to try:** download it, open the ZIP, then open your-data.html.
- **Details:** [DOWNLOAD_DATA.md](DOWNLOAD_DATA.md)
- **Status:** Live (PR #77, 28 December 2026).

## Delete my account
- **What:** a student can delete their account and everything in it: records, proof files, badges, chats and shared links. It happens right away.
- **Safe by design:** it asks for the password and the word DELETE. The database checks the password too, so an open laptop is not enough.
- **Where:** My profile, last link on the right ("Delete your account"). The privacy page links to it.
- **How to try:** register a throwaway account, add something, delete it, then try to sign in again. Do not use your own account.
- **Remember:** administrator accounts cannot be deleted here, so the project never loses its last administrator.
- **Details:** [DELETE_ACCOUNT.md](DELETE_ACCOUNT.md)
- **Status:** Live (PR #76, 28 December 2026).

## Privacy page
- **What:** a public page that says in plain words what is kept, who sees it, what the AI gets and how to remove it.
- **Also corrected:** the upload page now says that a reviewer may let the AI read a proof. It said only reviewers could open files.
- **Where:** `/privacy`, linked at the bottom of the homepage, on sign in and sign up, and where proof is uploaded.
- **Remember:** the contact section appears only after a contact address is set in Vercel.
- **Details:** [PRIVACY.md](PRIVACY.md) lists the code behind every statement.
- **Status:** Live (PR #75, 27 December 2026).

## Professional icons, a portfolio fix and the project audit
- **Icons:** one professional family (Phosphor) in the whole app. The grey 3D pictures and typed ticks, plus signs and arrows on the homepage are gone.
- **Fixed:** a pass on the new React or SQL questions did not show on the profile portfolio. Earlier passes were not affected.
- **Also:** a proper page when something crashes, security updates for build tools, and one command that runs every signed-in test.
- **Audit:** what is strong, what is weak and what to do next, in order: [PROJECT_AUDIT.md](PROJECT_AUDIT.md).
- **How to try:** open the homepage in dark and light. For the portfolio, pass a check and open Profile portfolio.
- **Status:** Live (PR #74, 27 December 2026).

## Fairer skill checks and an honest "Ready to apply"
- **What:** React and SQL now have 20 questions each instead of 5. Every attempt picks five, one per topic, and first those you
  have not seen. "Ready to apply" now needs three proven skills; without them a high score says "Strong on paper".
- **Why the old questions were replaced:** their answers could be read in our public GitHub repository. The new ones are kept private.
- **Where:** Skill checks, and the label at the top of Career analysis.
- **How to try:** start the React check, end it, and start again: the same five questions return. After a full attempt, new ones appear.
- **Remember:** old passes stay valid. Nobody watches the student, so answers can still be looked up during a check.
- **Details:** [SKILL_CHECKS.md](SKILL_CHECKS.md), [CAREER_ANALYSIS.md](CAREER_ANALYSIS.md)
- **Status:** Live (PR #73, 27 December 2026), questions approved.

## One design for the whole app
- **What:** every page was redesigned, one at a time, with the same cards, buttons, icons and spacing in both themes.
- **Biggest changes:**
  - Overview and Applications open with the one next step.
  - Find opportunities is a list with the job details beside it.
  - All features has four groups: Start here, Learn, Show it, Find work.
  - A skill check shows only the question while you answer.
  - On a phone, the sign-in form is visible at once.
  - Public pages (checked profile, certificate) have larger text.
- **Homepage strip:** larger product screens, and it no longer stops under the pointer.
- **Renamed:** "Saved-profile CV" is now "Simple CV".
- **How to try:** open All features and visit each page, once in dark and once in light, also on your phone.
- **Details:** [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md)
- **Status:** Live (PR #72, 27 December 2026).

## New homepage
- **What:** the first line now says what CareerForge does and for whom. New: a real job search with the real number of
  openings, an example you can play with ("What if I fail this course?"), common questions, and a full footer.
- **Kept:** the turning emblems, the profile picture area, the Forge walkthrough, the typed strip and both themes.
- **Where:** the homepage. Links shared in chats now show a picture.
- **How to try:** search "React" without signing in, then press "I fail it" on Data Structures.
- **Good to know:** the number of openings is renewed every hour. If the database is away, the number is left out. The
  graduation and career examples use an invented student and the same code as the real tools.
- **Details:** [HOMEPAGE.md](HOMEPAGE.md)
- **Status:** Live (PR #71, 27 December 2026).

## Instructor questions, and a fairer career score
- **What:** 22 likely questions with short answers for skill checks, trust badges and career scoring, each tied to the code.
- **Where:** [INSTRUCTOR_QUESTIONS.md](INSTRUCTOR_QUESTIONS.md). It also links to the questions of the other tools.
- **Fixed on the way:** the career score depended on the order you typed your skills. Now your best proof always counts.
- **Status:** Live (PR #70, 27 December 2026).

## Graduation simulator
- **What:** shows the term you graduate in, and what changes if you fail a course or take it later.
- **Where:** Graduation simulator in the menu, under Learning, or the link in the Academic planner.
- **How to try:** add a few courses in the planner and fill "Needs first" (CS320 needs CS201). Open the simulator and press
  "I fail it" on CS201. The date, the courses that carry the delay and both paths appear.
- **New in the planner:** "Offered in", for courses that run only in Fall, Spring or Summer.
- **Good to know:** trying things never changes your plan. Summer is off until you turn it on.
- **Remember:** it counts up to 15 credits a term until you change it under "How you study".
- **Also:** this was the last unfinished tool, so "Coming soon" is gone from the menu.
- **Details and instructor questions:** [GRADUATION_SIMULATOR.md](GRADUATION_SIMULATOR.md).
- **Status:** Live (PR #69, 27 December 2026).

## Academic planner
- **What:** your courses, credits and grades in one place: how many credits are done, your average, and which course to take
  first for the career you want.
- **Where:** Academic planner in the menu, under Learning.
- **How to try:** enter your degree and the credits it needs, press "Paste a list" and paste a few lines such as
  "CS201 Data Structures 3 85". Then pick a career next to "Take these first".
- **Good to know:** a repeated course counts once, a grade below your pass mark is a fail, and "Needs first" keeps a course
  behind the one you must pass before it.
- **Remember:** it starts from your own courses. There is no university catalogue inside, because we have no real one.
- **Details and instructor questions:** [ACADEMIC_PLANNER.md](ACADEMIC_PLANNER.md).
- **Status:** Live (PR #68, 27 December 2026).

## Application insights
- **What:** a page that counts your own applications: how many employers replied, how long they took, where applications stop,
  what gets interviews, and up to three next steps. No AI, so the same history always gives the same answer.
- **Where:** Application insights in the menu, or "See what works" on the Applications page.
- **How to try:** save a job, mark it Applied, then Interview, and open the page. Press "Correct days" to say when it really happened.
- **Honest numbers:** new applications get two weeks before silence counts, practice ones are kept apart, and a difference is
  only called clear when it is unlikely to be chance.
- **Also:** a ready follow-up message for employers who stayed silent, and the CV & Portfolio editor now has the calm style too.
- **Remember:** history began on 27 December 2026. For jobs moved earlier, the day is shown as unknown.
- **Details and instructor questions:** [APPLICATION_INSIGHTS.md](APPLICATION_INSIGHTS.md).
- **Status:** Live (PR #67, 27 December 2026).

## A calmer look, and a new homepage strip
- **What:** the homepage and every page of the app share one calm style: one clear font, soft panels instead of outlined
  boxes, round buttons, labels in normal letters and more space. The ideas come from studying Mobbin; its pictures and words
  are not used.
- **Homepage:** the numbered slider is replaced by a strip like the one in your recording. A sentence types itself ("Find a
  job that fits me"), example screens drift past, and they blur into the next set when the sentence changes.
- **Where:** the homepage, then any page after signing in. Dark and light.
- **How to try:** open the homepage, scroll to "Say what you need next." and press "Turn my notes into a CV". The round
  button beside it pauses the strip.
- **Kept:** the side menu, the moving background, the workshops ring, the Forge and the profile ring.
- **Remember:** the people and companies on the example screens are invented, and the page says so.
- **Status:** Live (PR #66, 27 December 2026).

**Instructor questions**
1. *Why one stylesheet loaded last (`src/app/calm.css`)?* Shape and type are decided in one place, so every page stays the same
   and one file shows the whole style.
2. *How does the light theme work?* The build adds a light colour beside each dark one (`postcss/light-theme.cjs`), and tests
   check that text keeps enough contrast.
3. *What if someone cannot watch moving things?* With "reduce motion" on their device the strip stands still and can be
   scrolled by hand. Everyone has a pause button.
4. *Does the font slow the page or tell another company who visits?* No. It is served from CareerForge itself, and only the
   letters a page needs are loaded.

## Job search understands similar words
- **What:** searching "nurse" also finds "Nursing" and "Infirmier"; "lawyer" also finds "Legal Counsel". 28 common jobs are covered.
- **Where:** the search box in Find opportunities.
- **How to try:** search "lawyer", "secretary" or "doctor".
- **Also:** the automatic job refresh now checks that it talks to the real database server.
- **Admins:** one university account was made an admin on 23 November for reviewing proof. It is a student again since
  27 December; the only admin on the live site is the separate admin account.
- **Status:** Live (PR #65, 27 December 2026).

## Jobs from eight sources, matched to each person
- **What:** Find opportunities now holds about 3,800 real jobs in 18 fields, not only technology: Lebanon, the region, remote
  and Europe. The same job on two sites is shown once, and closed jobs disappear.
- **Where:** Find opportunities in the menu. Visitors can now browse it without an account.
- **How to try:** open "What are you looking for?", tick Health & care and save: those jobs move up. Each card says why it
  fits. Then search "nurse", or filter by Lebanon.
- **Matching:** skills, meaning, level, field and your choices. With ten invented profiles, 98 of the first 100 jobs were in
  the right field, against 58 before.
- **Refresh:** three times a day by itself, with a database login that can only write jobs.
- **Applying:** for real jobs the Application agent writes the CV text and letter and you send them on the employer's page.
  Employers' systems do not allow outside programs to apply, so CareerForge does not.
- **Remember:** Jooble (Emirates, Saudi Arabia, Egypt) is built but off until you register for its free key. Arbeitnow needs
  an agreement if CareerForge ever becomes a business.
- **Details and instructor questions:** [LIVE_JOBS.md](LIVE_JOBS.md).
- **Status:** Live (PR #64, 27 December 2026).

## Application agent, part 2: practise sending
- **What:** after you approve an application for a demo job, you fill in the employer's form and send it to a practice
  employer inside CareerForge. You get a reference number, the tracker moves to Applied, and you can withdraw.
- **Where:** Application agent in the menu, under your approved application. "Your rules" and "History" are below it.
- **How to try:** save a demo job (for example Software Engineering Intern), prepare and approve it, tick "Allow sending to
  practice employers", save, answer the questions and press Send application. Press it twice: only one arrives.
- **What keeps it safe:** nothing is sent without your consent and your click. Questions about work permits, salary or start
  dates are never guessed. Real jobs cannot be sent; you apply on the employer's own page.
- **Your rules:** the most applications in 24 hours, the match under which the agent asks first, companies to leave out.
- **History:** also records every tracker change from now on, which Application insights will need.
- **Details and instructor questions:** [APPLICATION_AGENT.md](APPLICATION_AGENT.md).
- **Status:** Live (PR #63, 27 December 2026).

## Application agent, part 1: prepare and approve
- **What:** choose a job and the agent writes CV text and a cover letter from your saved profile. You watch each step:
  a writer, a reviewer and a meaning checker (AI), with a fact check in plain code. You edit, approve or decline.
- **Where:** Application agent in the menu, or "Prepare my application" when you open a job.
- **How to try:** save a job, open Application agent, press Prepare application. Refresh: the result is still there.
- **What keeps it honest:** a sentence your profile does not support goes back to the writer, at most twice, and is then
  left out. A match under 35% stops first and asks you. The agent only reads your profile and never changes it.
- **What it does not do:** it sends nothing to an employer and does not mark a job as Applied.
- **Weaknesses fixed before release:** a meaning check now catches false sentences built from true words (49 of 49 in
  our test, against 5 of 49 before); your own edits are checked too; bullet points can be edited; 60 AI steps a day
  per student instead of 15, and 1,000 a day for the whole site instead of 150.
- **Also fixed:** changing a password no longer fails because the leaked-password service was slow once; it asks twice.
- **Details, measurements and instructor questions:** [APPLICATION_AGENT.md](APPLICATION_AGENT.md).
- **Status:** Live (PR #62, 27 December 2026).

## Adapt this project to me
- **What:** on any CareerForge project brief, "Adapt with AI" rewrites it as build steps around the topics you still
  need, in a theme you choose (for example "a football club"). Your version is saved to your account.
- **Where:** open a project from Project ideas or any roadmap; look for "Make it yours" under the brief.
- **How to try:** open Project ideas, choose a brief, type a theme and press Adapt with AI. Refresh: it is still there.
- **What keeps it honest:** the AI cannot drop a requirement (code puts it back), add invented numbers or links, or
  name a gap you do not have. The original brief stays below your version.
- **Limits:** 5 a day per student. Details and instructor questions: [PROJECT_IDEAS.md](PROJECT_IDEAS.md).
- **Status:** Live (PR #61, 26 December 2026).

## The AI assistant names its sources (RAG)
- **What:** before answering, the assistant searches CareerForge's own roadmaps, lessons, projects and pages. The
  answer shows small numbers and a "Sources in CareerForge" list that opens the exact topic.
- **Where:** AI assistant in the menu.
- **How to try:** ask "How do SQL joins work?" and open a source. Then say "thanks": no sources appear.
- **Also new:** if you share Career matches, the assistant sees your next Critical topics, so "What should I learn
  next?" gets a specific answer.
- **How it works:** the search runs on our own server with a small free model. It adds no extra AI calls and needs
  no database change. Details and instructor questions: [ASSISTANT.md](ASSISTANT.md).
- **Remember:** roadmap.sh content is not used. Its licence allows personal use only without the owner's consent.
- **Status:** Live (PR #60, 26 December 2026).

## Projects picked for your skill gaps
- **What:** Project ideas now starts with up to three projects chosen for you. Each one practises several of your
  missing skills at once and says which ones. Projects you started come first; finished ones are not offered again.
- **Where:** Project ideas in the menu, or "Projects for these gaps" in Career analysis.
- **How to try:** open Project ideas, choose a career and press Show. Click a gap to open its topic. Start a project,
  come back, and it is first in the list.
- **How it works:** fixed rules, no AI and no database change. Details: [PROJECT_IDEAS.md](PROJECT_IDEAS.md).
- **Remember:** the list of topics each project practises was written for this project; no expert has reviewed it.
- **Instructor questions:** answered in PROJECT_IDEAS.md (why no AI, why a written list, which algorithm, privacy).
- **Status:** Live (PR #59, 26 December 2026).

## Nine new roadmaps from official sources, fresh live sessions, and a sync that stops failing
- **New roadmaps (99 in total):** careers: Penetration Tester, SOC Analyst & Incident Responder, Security Compliance
  & Privacy Analyst, Site Reliability Engineer, Business Analyst. Skills: Microsoft Azure, Google Cloud, Statistics
  for Data, Microsoft Excel.
- **Why they can be trusted:** each topic written for these roadmaps links only to the original source: standards
  bodies and public agencies (NIST, CISA, OWASP, MITRE, the EU), universities and teaching non-profits (MIT, Brown,
  Khan Academy), or the maker of the tool (Google, Microsoft and others). A test fails if any other site is added.
  Topics shared with older roadmaps keep their existing links. The text is our own and no expert has reviewed it.
- **Workshops:** five ended sessions removed and eight checked Microsoft Reactor sessions added, from 6 January to
  31 March 2027. Issue #57 closes itself at the next weekly check.
- **Weekly roadmap sync:** it failed every week because GitHub does not let it open a pull request. It now opens an
  issue with a link instead, and does nothing when only dates changed.
- **Where:** `/learning-roadmap`, `/career-analysis` (it now ranks 39 careers), `/workshops`.
- **How to try:** search "azure" or "compliance" in Learning roadmap, open a topic and check who published the link.
- **Remember:** the new topics have links and summaries but no short lessons yet.
- **Instructor questions:**
  - *How do you know the content is reliable?* An allow-list of original publishers, checked by an automated test, and
    a script that opens every link.
  - *Why not copy roadmap.sh?* Its licence forbids republishing, so the text is original and we only link to it.
  - *How is a roadmap stored?* As short text in the code. A parser and a schema check it when the app loads, so a
    mistake stops the build. Only a learner's progress is in the database.
- **Status:** Live (PR #58, 26 December 2026).

## Admin accounts get their own dashboard, and no student pages
- **What:** signing in with an admin account now opens the **Admin dashboard** (`/admin`): how many things need
  you, four numbers that open their page (proof waiting, with how many are flagged as edited or copied;
  interviews to score; skill checks live, with attempts and pass rate; workshops open), the proof queue with the
  newest uploads, each live skill check with its pass rate and any drafts, upcoming workshops, and three short
  rules. The side menu for admins shows only Dashboard, Review proof, Skill checks studio, Project interviews,
  Workshops & certificates and Sign out. Student pages send an admin back to the dashboard.
- **Why:** this is the admin dashboard in the project report; an admin account is for running CareerForge, and a
  separate student account is for testing it.
- **Where:** `/admin` (admins only; other people get "not found").
- **Status:** Live (no database change).

## An Admin section in the menu
- **What:** admins now see an **Admin** section at the bottom of the side menu: Review proof, Skill checks studio,
  Project interviews, Workshops & certificates. Before, admin pages could only be opened by typing their address.
  Students never see it, and every admin page still checks the role on the server.
- **Where:** the side menu on every signed-in page.
- **Status:** Live (no database change).

## Polish: one clean beam, a leaves-only clover, real stars, and the assistant sees saved jobs
- **Slider light:** simplified to one beam: a thin bright light line at the bottom and one soft cone of light.
  When a slide opens the beam opens upwards and the result emerges from it (rising, sharpening, growing to full
  size), then floats. The rings, sparks and scan line are gone. The beam is stronger in the white theme, and the
  3D emblems are larger with a stronger glow.
- **AI assistant mark:** the clover is now leaves only (no stem, no centre dot), also as the menu icon.
- **Assistant:** a fourth sharing choice, **Saved jobs**: the jobs in your tracker, their status and the skills
  they ask for, so it can answer "what should I learn for the jobs I saved?" (found by the live test).
- **Overview stars:** proven facts are now real stars (a four-point sparkle with a soft halo and a slow glint),
  and each one lights with a ring of light when it appears; facts in review are smaller amber sparkles.
- **Fixes:** the sidebar badge no longer shows letters from placeholder text ("Ya", "Yw", "CF") when no name is
  saved (a person icon instead); the "Passed on" date on Skill checks is formatted the same on the server and in
  the browser (a React warning on the live site).
- **Status:** Live (no database change).

## Results built by light, a clover for the AI, a quicker slider
- **Slider:** under each result a pad glows in the slide’s colour. When a slide opens a beam of light rises,
  a line sweeps up while the result is built from the bottom up, sparks drift through the light, and the
  finished document lifts off and floats; its lower edge stays lit with a soft reflection beneath. The small
  pieces (for the portfolio: the phone version and "Live" pill) pop out of the beam. Slides now change every
  4.5 seconds, and the hand cursor shows only while dragging.
- **3D emblems:** each slide now opens with a real 3D object above its title (shield, check mark, map pin,
  medal, document, briefcase, folder, chat bubble, computer), made graphite and lit from below in the slide’s
  colour, rising and floating gently. They come from the free 3dicons library (CC0: free for commercial use),
  9 small files of 56 KB in total. AI-made images were the first choice, but the OpenRouter account’s privacy
  guardrail blocks every image model, so nothing was generated.
- **AI assistant:** a new mark, an original black four-leaf clover (near-black with a lime edge in the dark
  theme). It turns slowly while open and its leaves breathe while it is thinking; the menu icon is the same
  clover as an outline. It replaces the wireframe globe everywhere.
- **Where:** the homepage slider; the assistant page, menu and homepage.
- **Status:** Live (no database change).

## Homepage results that float, a fifth Forge step, and a background-only switch
- **Slider:** no more photos. Each slide now shows only what CareerForge gives you, as floating documents on a
  quiet dotted stage that lean towards the mouse and drift gently: a checked-profile page, "SQL is now Verified",
  a roadmap in progress, a certificate with a phone scanning it ("Valid"), an A4 CV ("PDF ready"), matched jobs
  with fit rings, an application board with "Interview booked", a saved AI answer, and the published portfolio
  website in the builder’s own design, with its phone version and "Live at /u/karim-nassar".
- **The Forge:** a fifth step, "Your portfolio goes live", shows the same portfolio design for the sample person;
  the profile card reaches 100% with "Portfolio published".
- **Motion switch:** now controls the **background only** (its label says "Background on/off"). The slider, the
  Forge walkthrough, the workshops ring and the AI globe keep moving; they still stop for a device set to reduce
  motion, and the slider, ring and Forge keep their own pause buttons.
- **Where:** the homepage; the switch is site-wide.
- **Status:** Live (no database change).

## The Forge becomes a working bench, and the slider works with motion off
- **What:** The homepage "Bring your documents. Leave with proof." section is rebuilt. The four steps are
  buttons; each plays a short, true-to-life scene on a bench next to a sample profile card: the CV is scanned
  and its details fly in (you approve each one), the diploma is checked line by line and stamped "Reviewed",
  an SQL skill check is answered and the score counts up to 5/5, and a phone scans a certificate QR code that
  reads "Valid". With each step the profile card earns a badge and its ring fills (25% to 100%). It moves on by
  itself only while you are not using it, with a "Pause the walkthrough" link. The old "Passed in time" text
  is gone (checks have no time limit now).
- **Fixed:** with the site’s "Motion off" switch on, the slider’s example windows (and the old Forge badges)
  stayed frozen on their first, invisible frame. Now, with motion off, everything simply shows in its finished
  state; the same rule is built into the new Forge.
- **Where:** the homepage.
- **Status:** Live (no database change).

## Skill checks: no timer, part of verification, and connected everywhere
- **What:** Skill checks are now clearly part of verification: passing one is the fastest way to make a
  skill Verified ✓. There is **no time limit** any more: take your time, leave and come back, even reload;
  your answers wait. To keep it fair without a clock, every attempt shows the questions and the answers in
  a **new order**, the server does the grading, and after a failed attempt you can try that skill again
  **24 hours later** (you see exactly when). The check itself is calmer: one question at a time with a
  progress bar, keys A B C, a review screen before sending, and a clear result (pass: "React is now
  Verified" with links to your CV and to jobs that ask for React; not yet: when you can retry, plus the free
  roadmap).
- **Connected where it belongs:** the Verification page (the check opens right there in a window), your
  profile (skills that have a check get a direct link), job details (skills in the posting that have a check),
  skill roadmaps ("Prove React when you are ready"), career analysis gaps ("Prove it"), CV analysis next steps,
  and `/skill-checks?skill=React` opens a check directly. A skill that isn't on your profile can be added and
  started in one click.
- **Note:** your project report (requirement R1) mentions "a time limit"; this follows your request to remove it.
- **Where:** `/skill-checks`, `/account/verification`, `/account`, `/jobs`, `/learning-roadmap/react`, `/career-analysis`.
- **Status:** Live since 26 Nov 2026 (migration 202611260002 applied to production, PR #49).

## My profile, CV & Portfolio and the homepage slider, redesigned
- **My profile:** the form is now grouped like a settings page in a well-made app: The basics, Your story,
  Education and Skills, each with a one-line explanation on the left and the fields on the right. Skills
  are tags: type one and press Enter (or paste a list); suggestions are the skills employers ask for; proven
  skills show a ✓. A small map at the top of the form shows each part with a ✓ once it is filled in, and
  jumps to it; your sign-in email sits apart, in the shortcuts card. The save bar stays quietly at the end and only follows you down the page when there is
  something to save, with a Discard button. Once all seven profile steps are done, the checklist steps aside.
- **No CV or portfolio yet?** The profile shows one clear card, "You don't have a CV or portfolio yet",
  with a picture of the result and a button to CV & Portfolio. After saving, the message points there too.
  Once you have one, a side card shows "Your portfolio is live" with its link (or "Finish and publish").
- **CV & Portfolio:** the top bar is one calm row: the name, "Saved" and "Live at /u/…" on the left; Notes,
  a "More" menu (saved-profile CV, profile portfolio) and one main button (Publish website / Manage live
  site) on the right. The notes panel opens with the three steps: write, generate, edit and publish.
  The editing toolbar is one row: Web portfolio / CV, then only the controls that change what you see (CV
  style; colour for the portfolio and the Modern CV; light or dark for the portfolio), and Download PDF as the
  main button. One short line under it says what the chosen CV style is for.
- **Homepage:** the 3D ring is replaced by a 2D slider. Tabs on top (Profile, Skill checks, Roadmaps,
  Workshops, CV, Jobs, Applications, AI assistant, Portfolio); each slide explains the tool with three
  points and a true number, next to a live-looking example of the tool itself (a profile with checked
  facts, a skill-check question, a roadmap, a certificate, a CV, matched jobs, an application board, an AI
  answer, and a portfolio website like the builder's). All examples use one fictional person and say
  "Example". Swipe, drag, arrows, tabs or the keyboard; it moves on by itself only while you are not using it.
- **References used:** Mobbin (edit-profile and settings screens from Base44, Buy Me a Coffee, Flodesk and Lindy;
  feature-tab sections from Ada and Heron AI), SaaSFrame (user-profile and empty-state guides), Page Flows (profile
  flows), Godly, Dribbble and Awwwards for overall polish. Principles only; nothing copied.
- **Where:** `/account`, `/documents`, the homepage "Everything inside" section.
- **Status:** Live since 26 Nov 2026 (PR #48, no database change).

## AI assistant: chats are saved to your account, and the page looks like ChatGPT or Claude
- **What:** Every chat with the AI assistant is saved to your account, like ChatGPT or Claude. Come back to a
  helpful chat any time: after a refresh, another page, signing out, or on your phone. A sidebar lists your
  chats by day (Today, Yesterday, Previous 7 days...); click one to continue it, rename it, search them, start
  a "New chat", or delete one or all. Each chat has its own link, so a refresh reopens the same chat. If the page
  closes while an answer is being written, the answer is still saved. The page now looks like the chat apps
  people know: one calm reading column, answers as clean text next to the globe with numbered and bulleted
  lists, your messages in soft bubbles, and one message box with the "Share" choices inside it. A new chat shows
  the greeting, the box and the suggestions together in the middle. On phones the chat list slides in from the
  menu button.
- **Privacy:** only you can see your chats (checked by the database itself, not just the page). Delete any chat,
  or all of them, whenever you like; deleting your account deletes them too.
- **Where:** `/career-assistant`.
- **How to try:** ask a question, then refresh, sign out and in again, or open it on your phone: the chat is in
  the sidebar. Rename it with the pencil, delete it with the bin.
- **Status:** Live since 26 Nov 2026 (migration 202611260001 applied to production, PR #47).

## A full showcase test case, and three builder fixes it found
- **What:** A new script, `scripts/demo-showcase.mjs`, runs CareerForge end to end on the development copy with the
  real AI, as one fictional student (Karim Nassar, a computer science graduate in Beirut), and writes a pass/fail
  report with screenshots. 15 test cases: new account; AI reads his CV and fills the profile; languages with an
  IELTS score; proof for the degree and the English score; a reviewer runs the AI check and approves; a React
  skill check; a workshop certificate issued by a trainer and checked by a visitor; the best jobs saved and
  tracked; CV vs job with an AI explanation; career analysis with the AI coach; the AI assistant; a CV and
  portfolio written by AI from rough notes and published as a website; the public page of checked facts; and the
  Overview in dark, white and phone views. Result: **15/15 passed**. The demo accounts stay on the development copy
  so they can be shown; their passwords are only in the private `.deployment` folder. Each run starts clean.
- **Bugs it found and fixed (CV & Portfolio builder):**
  - After "Generate with AI", missing contact details were kept from the built-in sample, so a real person's
    portfolio could show the sample's email, phone, LinkedIn and GitHub. Now only details the person typed are kept.
  - If the AI found nothing usable in the notes, the builder wiped the preview and still said "Done". Now it keeps
    the preview and explains what to write.
  - Names, job titles, companies and projects that come back all in lowercase get capitals ("karim nassar" →
    "Karim Nassar", "bs in computer science" → "BS in Computer Science"); sentences stay as written.
  - The demo-mode note no longer mentions an old AI key.
- **Where:** `/documents`, published portfolios; the script in `scripts/`.
- **Status:** Live since 26 Nov 2026 (PR #46, no database change).


## Faster, more private CV & Portfolio page
- **What:** Measured every signed-in page on a real production build (signed in): all answer in 0.25–0.5 s
  with no heavy browser work. The learning roadmap and workshops were fine (their earlier slow numbers were
  development-mode overhead). One page needed work, CV & Portfolio:
  - **One session check instead of two:** the page asked Supabase "who is this?" twice in a row before
    loading your draft. Now once, which makes the page about 0.5 s faster to arrive.
  - **Fonts from CareerForge, not Google:** the builder's two typefaces were fetched from Google Fonts when
    it appeared (so each visitor's address went to Google, and the big name could flash in a fallback font).
    They are now served by CareerForge itself, preloaded. Published portfolios use the same fonts.
  - **The top of the preview appears at once:** its fade-in now starts on the first paint instead of
    waiting for the page's script; sections further down still fade in as you scroll.
  - Result on the production build: the builder is fully drawn about 0.9 s after opening the page.
- **Where:** `/documents` and published portfolios (`/u/<name>`).
- **Tests:** the full account live test passes (it includes the builder, saving and publishing).
- **Status:** Live since 25 Nov 2026 (no database change).


## Faster "Find opportunities": short descriptions first, full text when you open a job
- **What:** The jobs page used to download every job's full description (about 900 characters each, 182
  jobs). Cards only show the first lines, so the list now gets a short excerpt (cut at a word, ending in "…"),
  and when you open a job its full description loads at once from a new private endpoint. The page went from
  354 KB to 263 KB. Search, filters, matching and saving work exactly as before.
- **Where:** `/jobs`, and the job window.
- **Tests:** new unit tests (one job by id, bad ids refused, anonymous callers refused, missing jobs 404,
  excerpts cut on a word). The live jobs test passes (176 listings, filters, paging, layouts). Its counts now
  skip expired or stale listings, as the page always has.
- **Status:** Live since 25 Nov 2026 (no database change).


## Friendlier forms everywhere (with a human touch)
- **What:** Every form now shares one calm, clear design, in both dark and white mode, with small touches
  that make it feel alive and easy.
  - **All fields:** bigger, softer inputs (48 px tall, 16 px text on phones so nothing zooms), a clear glow
    when you click in, a red ring with a message only after you have tried (never while you start typing), a
    small ✓ once a required field is filled correctly, tidy dropdown arrows, and a spinner on the button while
    a form is working. Errors arrive with a small nudge; good news pops in.
  - **Sign in and register:** a greeting for the time of day ("👋 Good evening, welcome back"), a show/hide
    password button, a Caps Lock warning, and when registering a live checklist (12+ characters, lowercase,
    uppercase, number, symbol) that ticks green as you type, plus "✓ Passwords match". Password reset uses the
    same fields.
  - **Profile:** live counters on the headline and long texts ("39 / 160", amber near the limit), your skills
    appear as chips while you type, and a floating "Unsaved changes" save bar stays in reach while you edit.
    Long names, headlines and skills now wrap instead of pushing the page sideways (an older layout bug).
  - **Education & work:** friendly examples in each field ("For example: BS in Computer Science").
  - **CV analysis:** "(optional)" stays next to its label, so the two fields line up.
  - **Jobs and applications:** the technical notes at the top moved into a small "About your data" section,
    like the Overview, so the pages open on what matters.
- **Where:** `/login`, `/register`, `/reset-password`, `/account`, `/account/history`, `/cv-analysis`,
  `/jobs`, `/applications`, and every other form (proof links, languages, skill checks, workshop submission).
- **Tests:** the full account live test passes again. Several old checks were updated to today's pages
  (the profile skills list, the constellation, the "More" features group, folded "Coming soon" tools, the
  learning gap summary), and two flaky steps were made reliable.
- **Status:** Live since 25 Nov 2026 (no database change).


## Faster Overview: 79% less to download
- **What:** The Overview used to download the whole job catalogue (up to 500 listings with descriptions) but
  only shows the 2 best matches. The server now picks the best 6 and sends only those, plus your tracked
  roles. The page went from 318 KB to 67 KB, which matters most on phones. The journey steps now load at
  the same time as the job list instead of after it. Matching works exactly as before (the same ranking
  code is now shared by the page and the server, with a new test).
- **Where:** `/dashboard` (Overview).
- **Status:** Live since 25 Nov 2026 (no database change).
- **Remember:** "Find opportunities" (`/jobs`) still loads the full list, because its filters work on all
  jobs in the browser (354 KB). Moving its filters to the server is a possible next speed step.


## AI assistant: a turning wireframe globe (after the reel you shared)
- **What:** The assistant's round orb is replaced by a small 3D wireframe globe like the Instagram reel: a net
  of thin lines with a slightly broken, jagged surface, warm sparks flickering inside (gold, green, lilac) and two
  faint halo rings, slowly turning. When the assistant is thinking it spins faster and the sparks get busier.
  - **White mode:** black ink lines with gold sparks, very close to the reel. **Dark mode:** pale mint lines.
  - **Where it shows:** the big welcome globe, the header, the "thinking" bubble, and a still version on each
    reply (still, so long chats stay light). The sidebar "AI assistant" icon is now a small globe too, and the
    homepage AI card uses the mini globe.
  - Drawn on a small canvas (no 3D library, no extra download). It stops when off screen, in a hidden tab,
    with "reduce motion", or when the Motion switch is off.
- **Where:** `/career-assistant`, the sidebar, and the homepage ring's AI card.
- **Status:** Live since 25 Nov 2026 (no database change).


## Faster, richer 3D rings (homepage and workshops)
- **What:** Both 3D rings turn smoothly and can be scrolled with the mouse wheel.
  - **Smoother:** while a ring turns, only each card's position and fade change, so the browser no longer
    restyles the whole card every frame. When a new card reaches the front, only two cards are redrawn
    instead of all of them. Mini animations run on the front card only. Measured on a local production build:
    the long pauses at each turn are gone.
  - **Homepage ring "Everything inside":** each card now has a real photo (free CC0 photos already used by
    workshops) and a true number from the app's own data: 90 free roadmaps (34 careers, 56 skills, 2,222
    topics), 26 free workshops, 5 questions per skill check, 5 application stages, 20 free assistant questions
    a day, and more. A ninth card, "Workshops with certificates", was added. Photos load before the ring comes
    into view. It starts turning sooner (3.2 s per card) and shows "Scroll, drag or use ← →".
  - **Mouse wheel:** over the ring, each wheel notch turns one card; after the last card the page scrolls on.
  - **White mode:** card text is black on white, accent links use a deep shade of their colour so they stay
    readable, and the photo header stays dark so its numbers read on any photo.
  - **Workshops ring:** the same speed fixes, and it moves on a little sooner (4.2 s per card).
- **Where:** `/` (after The Forge) and `/workshops`.
- **Try:** hover the ring and scroll the mouse wheel; switch to white mode with the sun/moon button.
- **Status:** Live since 25 Nov 2026 (no database change).

## Tested with the real AI, and a fix for "Saved" disappearing after AI profile fill
- **What:** With the new OpenRouter key (which has credits), every AI feature was tested on development with the
  real AI (DeepSeek V4.1 Flash) instead of the test AI. Passed: AI proof check (read a diploma and matched name,
  university, degree and dates), AI-drafted skill checks, CV vs job explanation, career analysis, the AI
  assistant, AI profile fill from a CV, and "Generate with AI". The whole run cost about $0.003.
  - **Bug fixed:** after the AI filled in a new profile and you pressed Save, the profile became strong enough
    that the AI panel folded away mid-save, so the "Saved" message never showed (the data was saved). The panel
    now stays open until you leave the page.
  - Two tests were updated to match today's pages (the free text check panel; a slower list refresh).
- **Where:** `/account` (AI profile fill); tests in `scripts/`.
- **Status:** Live since 25 Nov 2026 (no database change).
- **Remember:** project interviews were not tested with the real AI: that needs a real public GitHub
  repository. Since 25 Nov 2026 the live site uses the new OpenRouter key (ends …5b66), so AI works there too.

## Slim sidebar, "Your career constellation" and the homepage 3D ring
- **What:** Three design upgrades, keeping every existing animation.
  - **Slim sidebar:** narrower (236 px, 212 px on smaller laptops) with tighter rows, so the whole menu fits
    without scrolling. The four unfinished tools (Academic planner, Application agent, Application insights,
    Graduation simulator) are folded into one "Coming soon (4)" row that opens and closes. Same order, same
    collapse button, same phone menu; search (Ctrl K) still finds everything.
  - **Your career constellation (Overview):** replaces the old film banner. Every fact
    in the profile (degree, work, skill, language) is a star: checked facts glow green, facts in review shine
    amber, facts only stated are dim, and dashed "+" stars invite the next one. The stars join into a
    constellation that draws itself, with short labels, a profile-strength ring, a count ("0 of 5 facts are
    checked") and one big next-step button. The film banner is gone; if proof data cannot load, the stars
    come from the profile's skills and education.
  - **Homepage 3D ring "Everything inside":** right after The Forge, the eight tools turn on a 3D ring, each
    card with its live mini-picture (profile, skill checks, CV, jobs, tracker, learning, AI assistant,
    portfolio), its own colour and a button into the tool. It turns by itself, stops under the mouse or
    keyboard, and can be dragged, swiped, or moved with the arrows, the dots or the arrow keys. It replaces
    the grid of the same eight tiles, so nothing is shown twice.
- **Where:** the sidebar on every workspace page; `/dashboard` (Overview); `/` (homepage, after The Forge).
- **Try:** open the Overview signed in; open "Coming soon" in the sidebar; on the homepage, scroll to
  "Everything inside", hover a card, drag it, or press the arrow keys.
- **Status:** Live since 25 Nov 2026 (PR #36, no database change).
- **Remember:** all motion follows "reduce motion" and the site's motion switch; the ring's pause button
  shares the workshops ring setting.

## Design pass: immersive AI chat, "Your path" Overview, The Forge homepage (PR #34)
- **What:** Three pages redesigned to attract and guide, keeping the navigation bar and every
  existing animation (particle background, motion switch, Overview film, workshop ring, profile ring).
  - **AI assistant:** one immersive card with a living, turning orb; sharing choices as toggle chips with
    "What is sent?"; a personal welcome ("Hi Rana, what's your next move?") with four illustrated starter
    cards; avatars on messages, replies that slide in, a thinking orb, Copy buttons, link chips, and a
    floating composer that grows as you type.
  - **Overview:** opens on "Your path": a greeting, four steps (build your profile, prove it, choose a
    direction, apply) worked out from the real account, and one big next-step button. The film hero
    stays; technical notes moved to "About your data".
  - **Homepage:** new "The Forge" section: a CV, diploma, skill check and certificate fly into a profile
    card with sparks, checked badges and a filling ring. Text updated to today's product (four steps,
    new marquee, AI assistant tile, corrected "planned" notes).
- **Where:** `/career-assistant`, `/dashboard`, `/`.
- **Status:** Live since 25 Nov 2026.
- **Remember:** animations follow "reduce motion" and the site's motion switch; mock-up canvas kept for
  reference (private Claude artifact "CareerForge redesign mock-up").

## Downloadable workshop certificate with a QR code (PR #32)
- **What:** Learners can download their workshop certificate: "Download" on Workshops & certificates
  opens a printable A4 landscape certificate (name, result such as "passed the workshop assessment:
  88/100", workshop, dates, trainer, certificate id) with a QR code that opens the public check.
  "Print / save as PDF" saves it as one PDF page. Arabic names print correctly. Only the holder can open
  it (it shows their name); revoked certificates cannot be printed.
- **Where:** `/account/certificates` → "Download" → `/account/certificates/<id>/print`.
- **Try:** earn or create a test certificate, click Download, then Print / save as PDF.
- **Status:** Live since 24 Nov 2026.
- **Remember:** the QR code was decoded with an independent reader and opens the exact check address.
- **Docs:** [WORKSHOP_CERTIFICATES.md](WORKSHOP_CERTIFICATES.md).
## Smarter skill matching with a Hugging Face model (PR #31)
- **What:** CV analysis and career analysis now understand related skills. "PostgreSQL" or "MySQL"
  on a profile counts for a job asking "SQL"; "Django" counts for "Python"; "Next.js" for React and
  JavaScript. A close alternative (MySQL for a job asking PostgreSQL) earns half credit and the next
  step says "your MySQL is a head start". Spellings like "postgres", "ReactJS" or "k8s" are understood,
  and job titles match by meaning ("Backend Engineer" = "Backend developer"). Each match says why
  ("via Django"). Example: a profile with Django, MySQL and Next.js went from almost no skill credit to
  72% for a Backend Engineer posting.
- **How Hugging Face was used:** the free all-MiniLM-L6-v2 model compared 140 skills and proposed the
  closest ones; a person kept only the true links (the model also paired Java with Salesforce and
  English). The reviewed list lives in the project, so matching stays instant, free and identical in the
  browser and on the server — the model is never loaded by the site (its runtime is ~300 MB, too big
  for Vercel functions).
- **Where:** `/cv-analysis` (skill list shows "via …" and "close to your …"), `/career-analysis`
  (topic details say e.g. "Next.js (shows React)").
- **Status:** Live since 24 Nov 2026.
- **Remember:** to extend the list, run `scripts/suggest-skill-relations.mjs` and review its proposals
  into `src/data/skill-relations.ts` — never copy them blindly.
- **Docs:** [CV_ANALYSIS.md](CV_ANALYSIS.md) (Related skills).

## Free text check: reads scans and photos with OCR, no AI credits (PR #29)
- **What:** In the review queue, "Read the file" makes CareerForge read a proof file on its own
  server — the PDF's text, or OCR for scans and phone photos, in English, French and Arabic — and
  look for the claimed name, institution, degree and year, plus any registration numbers printed on
  it. It works today without OpenRouter credits, and the file is never sent anywhere. Bonus: a photo
  and a PDF of the same certificate now match across accounts by their text, and the AI check (once
  credits exist) reads scanned PDFs through this text instead of giving up.
- **Why not Hugging Face here:** checked on 24 Nov 2026. Hugging Face OCR models that run inside
  the server are either line-only (TrOCR) or too heavy (Florence-2), and Hugging Face's hosted API
  would send private diplomas to a third party with a tiny free allowance. Tesseract (open source,
  Apache-2.0) read every test word for word in about 0.3–2.5 s.
- **Where:** `/admin/claims`, "Text check · free · no AI" under each file.
- **Try:** upload a photo of a certificate from a test account and click "Read the file".
- **Status:** Live since 24 Nov 2026.
- **Remember:** production migrations applied 24 Nov 2026. Finding the words does
  not prove a file is genuine; missing words can be an OCR miss — the page says so.
- **Docs:** [CLAIMS.md](CLAIMS.md) (Free text check).

## CareerForge workshops with verifiable certificates (PR #28)
- **What:** CareerForge can now run its own workshops and issue certificates anyone can check online.
  An admin creates a workshop, assigns a trainer (by their account email) and records where the signed
  trainer agreement is kept. Learners enroll and choose whether their name shows on the public check.
  After the session starts the trainer marks attendance (and scores, for assessed workshops); after it
  ends they issue certificates — only to those who qualify, only once. Admins can revoke one with a
  reason; its public check then says "Revoked". Valid certificates appear on the checked-profile page.
  Certificates always say they are not an accredited qualification.
- **Where:** admin `/admin/workshops` (new "Workshops & certificates" tab); learners and trainers
  `/account/certificates` (linked from the Verify page); public check `/certificates/<id>`.
- **Try:** create a workshop as admin, assign yourself or a test account as trainer, enroll with another.
- **Status:** Live since 24 Nov 2026. No AI used.
- **Remember:** production migrations applied 24 Nov 2026. Real
  trainer agreements must be signed outside CareerForge first; only their reference is recorded.
  Not yet: certificate PDFs, emails, trainer sign-up requests.
- **Docs:** [WORKSHOP_CERTIFICATES.md](WORKSHOP_CERTIFICATES.md).

## Checked-profile page for employers; ✓ marks on the CV (PR #27)
- **What:** A user can switch on a private link (off by default) to a page that lists only what
  CareerForge checked: reviewed degrees, jobs and languages, skills passed in a timed check, and
  project interviews, each with how and when. Nothing self-declared, no files, no contact details.
  The saved CV marks reviewed entries with ✓, lists languages, and prints the link so an employer can
  confirm it; a published portfolio shows "See the facts CareerForge checked". If a checked record is
  edited it disappears from the page until checked again. "Make a new link" kills the old one;
  switching off stops the page (and the portfolio link) at once.
- **Where:** switch and preview on the Verify page (`/account/verification`), public page `/v/<link>`,
  CV at `/cv/saved`, portfolio footer on `/u/<name>`.
- **Try:** get one fact reviewed, turn the link on, open it in a private window.
- **Status:** Live since 24 Nov 2026. No AI used.
- **Remember:** production migrations applied 24 Nov 2026. The page is hidden from
  search engines; only people with the link can open it.
- **Docs:** [CLAIMS.md](CLAIMS.md) (Checked-profile page).

## Languages with levels, proved by test scores (PR #26)
- **What:** Users list the languages they speak, each at a CEFR level (A1–C2 or Native), optionally
  with a test result (IELTS, TOEFL, Duolingo, Cambridge, DELF/DALF, TCF, Goethe). Code converts the
  score into the level it supports, so the user is warned while typing ("IELTS 7.0 supports C1,
  lower than the C2 you claim") and the reviewer sees the same comparison plus whether the result is
  older than its 2-year validity. Each language is a claim: proof file or link → reviewer → badge.
  Editing a language after sending proof means new proof is needed.
- **Also fixed:** approving a record that the owner edited after sending proof used to hang for about
  15 seconds and say "did not finish"; it now says why at once (affected degrees and jobs on the live site).
- **Where:** Profile details (`/account/history#languages`), Verify page (`/account/verification`,
  new Languages group), admin review (`/admin/claims`).
- **Try:** add "English, C2, IELTS 7.0" and watch the warning; send any file as proof; review it as admin.
- **Status:** Live since 24 Nov 2026. No AI used.
- **Remember:** production migrations applied 24 Nov 2026. Next steps: a CareerForge
  timed language test (reading/listening), and showing language badges on the CV.
- **Docs:** [CLAIMS.md](CLAIMS.md) (Languages section).

## Proof integrity: copied, edited and forged proof; issuer links (PR #25)
- **What:** Catches fakers who reuse someone else's proof. Every file is fingerprinted on the admin
  side and compared with other accounts: identical file, same PDF text, same certificate number,
  near-identical image (re-saved or with an edited name). A file whose fingerprint was forged on the
  way in is shown in red. Users can add public certificate links from known sites only; Coursera
  certificates are checked with Coursera automatically (is the holder the same person?).
- **Where:** `/admin/claims` (under each file), "Add a verification link" on `/account/verification`.
- **Try:** upload the same diploma from two test accounts; add a Coursera link that is not yours.
- **Status:** Live since 24 Nov 2026. No AI used.
- **Remember:** production migrations applied 24 Nov 2026. Credly and other sites are opened by hand
  (they block automatic reading). Two real diplomas from the same template also look "near-identical":
  compare names, dates and numbers.
- **Docs:** [CLAIMS.md](CLAIMS.md) (Proof integrity).

## Career assistant chat (PR #24)
- **What:** A chat that answers career questions using only the parts of the profile the user ticks.
  Links only to real CareerForge pages; chats are not saved; 20 messages a day.
- **Where:** `/career-assistant`.
- **Status:** Live. Waiting on credits (or an `OPENAI_API_KEY` in Vercel to use OpenAI instead).
- **Docs:** [ASSISTANT.md](ASSISTANT.md).

## Project interviews (PR #23)
- **What:** A student proves a project is theirs: CareerForge reads their public GitHub repo, the AI
  prepares four questions about their own code, they answer in 20 minutes, an admin reviews.
- **Where:** `/account/projects` (student), `/admin/interviews` (admin).
- **Status:** Live. Waiting on credits.
- **Remember:** the real-AI test needs one of your public GitHub repos.
- **Docs:** [PROJECT_INTERVIEWS.md](PROJECT_INTERVIEWS.md).

## Career analysis (PR #22)
- **What:** Scores the profile against all 34 career roadmaps (code computes the scores) and an AI
  coach explains the real gaps.
- **Where:** `/career-analysis`.
- **Status:** Live. Scores work now; the AI explanation is waiting on credits.
- **Docs:** [CAREER_ANALYSIS.md](CAREER_ANALYSIS.md).

## CV vs job analysis (PR #21)
- **What:** Compares the profile with a job posting: a code score (skills, experience, role, education),
  next steps, and an AI explanation that may only mention real gaps.
- **Where:** `/cv-analysis`.
- **Status:** Live. Scores work now; the AI explanation is waiting on credits.
- **Docs:** [CV_ANALYSIS.md](CV_ANALYSIS.md).

## Timed skill checks for any skill (PR #20)
- **What:** The AI drafts question banks for any skill; an admin edits and publishes them; students
  take timed checks; a pass makes the skill "Verified".
- **Where:** `/admin/skill-checks` (studio), `/skill-checks` (students).
- **Status:** Live. Published banks work now; drafting new banks is waiting on credits.
- **Docs:** [SKILL_CHECKS.md](SKILL_CHECKS.md).

## AI proof check (PR #19)
- **What:** In the review queue the AI reads a diploma or certificate and code compares the name,
  institution, title and dates with the claim. A hint only; the reviewer decides.
- **Where:** `/admin/claims` → "Run AI check".
- **Status:** Live. Waiting on credits.

## Claims, proof and trust badges; profile strength ring (PR #18)
- **What:** Every degree, job and skill has a badge (Self-declared → Proof submitted → Reviewed /
  Verified). Users upload private proof; admins approve or reject with a reason. The profile ring
  shows how complete and proven the profile is.
- **Where:** `/account/verification`, `/admin/claims`, ring on `/account`.
- **Status:** Live. Admin: the separate admin account.
- **Remember:** admins cannot review their own claims; use a second account to test.
- **Docs:** [CLAIMS.md](CLAIMS.md).

## AI profile autofill and "Generate with AI" (PR #17)
- **What:** Upload a CV (or paste notes) and the AI fills the profile; every value is checked against
  the source so nothing is invented. The builder's "Generate with AI" writes real drafts.
- **Where:** `/account` ("I have a CV"), the CV & Portfolio builder.
- **Status:** Live. Waiting on credits.
- **Remember:** AI usage limits: 5 per user per day per feature, 150 per day site-wide, answers
  cached 30 days. Add credits at openrouter.ai/settings/credits (no redeploy needed).
- **Docs:** [AI.md](AI.md).
