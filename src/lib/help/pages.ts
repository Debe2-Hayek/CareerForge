/**
 * What every student page is for, in plain words. The robot explains pages with these texts, points at the parts, and gives
 * them to the AI, so an answer about the site comes from here and not from a guess. All texts are fixed and approved by the owner.
 *
 * `find` says where a part is on the page: a CSS selector when it starts with [ . or #, otherwise the first words of the
 * button, link, field or heading. `when` says what must exist before the part can be seen.
 */
export type HelpPart = { id: string; name: string; text: string; find: string; when?: string };
export type HelpPage = { name: string; about: string; start: string; tip: string; parts: HelpPart[] };

const page = (name: string, about: string, start: string, tip: string, parts: HelpPart[]): HelpPage => ({ name, about, start, tip, parts });
const part = (id: string, name: string, text: string, find = name, when?: string): HelpPart => ({ id, name, text, find, ...(when ? { when } : {}) });

export const helpPages: Record<string, HelpPage> = {
  "/dashboard": page("Overview", "See your progress and next steps at a glance.", "Do the \"Next step\" at the top.", "Come back here whenever you're not sure what to do.", [
    part("home-next", "Next step", "The one thing that helps you most right now.", "[aria-labelledby=\"next-title\"]"),
    part("home-path", "Your path", "Four steps: build your profile, prove it, choose a direction, apply.", "main ol[aria-label^=\"Your path\"]"),
    part("home-jobs", "Jobs for you", "The openings that fit your profile best today.", "[aria-labelledby=\"jobs-title\"]"), // The title is "Newest jobs" when matching is slow.
    part("home-applications", "Your applications", "The jobs you saved or applied for, and what comes next.")
  ]),
  "/account": page("My profile", "Add your skills, studies and work. AI can fill this in from your CV, and you choose what to save.", "List three or more skills you've really used.", "Send proof, such as a diploma, to have it reviewed.", [
    part("profile-ai", "Fill in your profile", "Upload a CV, write a few sentences, or type it yourself. Nothing is saved until you agree.", "[data-guide=\"profile\"]"),
    part("profile-basics", "Your details", "Your name, headline, place and a few lines about you."),
    part("profile-skills", "Your skills", "Write your skills here, with a comma between them."),
    part("profile-history", "Education & experience", "Your degrees and jobs, with dates."),
    part("profile-verify", "Verify my profile", "Prove your skills, studies and jobs, and see how many are confirmed.", "main .overview-row a[href=\"/account/verification\"]"),
    part("profile-cv", "Make your CV and portfolio", "When your profile says enough, continue to your CV from here.", "main .overview-row a[href=\"/documents\"]"),
    part("profile-save", "Save profile", "Your changes count only after you press this.")
  ]),
  "/account/history": page("Education & experience", "Your degrees, jobs and languages, with dates. Your CV, matches and applications use them.", "Add your university first, then any job, internship or volunteering.", "After adding a record, send proof on the Verify page to get it confirmed.", [
    part("history-education", "Add education", "Your university or school, your degree and the dates."),
    part("history-experience", "Add experience", "Jobs, internships and volunteering all count."),
    part("history-language", "Add a language", "The languages you can work in, your level, and a test result if you have one."),
    part("history-cv", "See them on your CV", "Opens a simple CV made from these records.")
  ]),
  "/account/verification": page("Verify your profile", "Send proof for a skill, job, degree or language. A person at CareerForge checks it, and it gets a badge.", "Send your diploma or one course certificate.", "Hide private numbers in a document before you send it.", [
    part("verify-badges", "What the badges mean", "Explains Self-declared, Proof submitted, Reviewed and Verified."),
    part("verify-more", "More ways to prove yourself", "Workshop certificates and an interview about your own project."),
    part("verify-share", "Share what is confirmed", "A link for employers. It shows only confirmed facts, never your files.")
  ]),
  "/account/projects": page("Project interviews", "Show that a public GitHub project is really yours. You answer four questions about your own code in 20 minutes, and a reviewer checks the answers.", "Paste the link of a public GitHub project you wrote yourself.", "Read your code again before you start. The 20 minutes cannot be paused.", [
    part("interview-link", "Public GitHub repository", "Paste the address of your project here."),
    part("interview-start", "Start a project interview", "First you prove the project is yours. The 20 minutes begin only later, when you press the interview button.")
  ]),
  "/account/certificates": page("Workshops & certificates", "Join a CareerForge workshop run by a trainer. When you complete it, you get a certificate that anyone can check online.", "Look for an open workshop. If there is none, use the free workshops from other organisers.", "Only CareerForge workshops give a CareerForge certificate.", [
    part("certificates-free", "Browse free workshops", "Opens the free workshops from other organisers.", "Browse free workshops", "when no CareerForge workshop is open")
  ]),
  "/account/data": page("Your data", "Take a copy of everything CareerForge keeps about you, in one ZIP file.", "Press \"Download my data\".", "The file is private, so don't leave it on a shared computer.", [
    part("data-download", "Download my data", "Makes the ZIP file: a page you can read, a file for programs, and your proof files."),
    part("data-inside", "What you get", "Lists what the file contains and what is left out.")
  ]),
  "/account/delete": page("Delete your account", "Removes your profile, proof, documents, applications and chats, right away. It cannot be undone.", "Download your data first if you want a copy.", "I can't delete an account for you. Only you can, with your password.", [
    part("delete-copy", "Download your data", "Keep a copy before you delete anything."),
    part("delete-confirm", "Confirm it is you", "Your password and the word DELETE are needed.")
  ]),
  "/career-analysis": page("Career analysis", "See which careers you're closest to and which skills are missing, with the most important first.", "Open your closest career and look at the Critical gaps.", "\"Explain with AI\" puts the result in plain words.", [
    part("career-closest", "Your closest careers", "The careers with your highest scores. Choose one to see its details."),
    part("career-any", "Any career", "Pick any career from the list, even one that is far from your profile."),
    part("career-plan", "Plan these gaps by month", "Turns what is missing into a plan with months, at your own pace."),
    part("career-demand", "What jobs ask for", "Counted in the job listings that are open now."),
    part("career-topics", "Topic by topic", "Every topic of this career: what you have and what is missing."),
    part("career-explain", "Explain with AI", "Explains the result and your top three priorities. It cannot change the score.")
  ]),
  "/skill-checks": page("Skill checks", "Answer five questions about one skill. Get four right, and it shows as Verified on your profile.", "Choose the skill you know best. There's no time limit.", "Not ready? Open the skill's free roadmap first.", [
    part("check-list", "The checks", "Each card is one skill. The button on it starts the check.", "[data-guide=\"checks\"] > :first-child"),
    part("check-other", "Another skill", "For a skill without a check: send a certificate or your own work, and a person reviews it."),
    part("check-all", "All verification", "Opens the page with all your proof.")
  ]),
  "/academic-planner": page("Academic planner", "Your courses, credits and grades in one place, and which course helps your career most.", "Fill in your degree, then paste the list of courses from your university.", "Write what each course needs first. The graduation simulator uses it.", [
    part("planner-degree", "Start with your degree", "Your degree, the credits you need and how you are graded.", "Start with your degree", "before you made a plan"),
    part("planner-paste", "Paste a list", "Copy your course list from your university and paste it here.", "Paste a list", "once you made a plan"),
    part("planner-first", "Take these first", "The courses that teach most of what your career needs.", "Take these first", "once your plan has courses you haven't taken"),
    part("planner-settings", "Degree settings", "Change your credits, grading or repeat rule.", "Degree settings", "once you made a plan")
  ]),
  "/graduation-simulator": page("Graduation simulator", "See when you will graduate, and what happens if you fail a course or take it later. Your real plan does not change.", "Add your courses in the Academic planner first.", "Try \"I fail it\" on a course that others depend on, to see how much it matters.", [
    part("simulator-planner", "Open the Academic planner", "The simulator reads your courses from there.", "Open the Academic planner", "while your plan has no courses"),
    part("simulator-load", "How you study", "How many credits you take in a term, and whether you study in summer.", "How you study", "once your plan has courses"),
    part("simulator-change", "What if?", "Choose a course, then \"I fail it\" or \"I take it later\".", "What if?", "once your plan has courses"),
    part("simulator-terms", "Term by term", "Which courses you would take in each term.", "Term by term", "once your plan has courses")
  ]),
  "/learning-roadmap": page("Learning roadmap", "Follow a path one topic at a time, with free courses. Your progress is saved.", "Choose a career, or start from a job you like.", "Each roadmap has projects you can add to your portfolio.", [
    part("roadmap-search", "Search roadmaps", "Type a job or a technology, such as \"data\" or \"React\".", "[data-guide=\"roadmaps\"] input, input[type=\"search\"]"),
    part("roadmap-roles", "Career roles", "Start here if you know the job you want."),
    part("roadmap-skills", "Skills", "Start here to learn one technology.", "h2=Skills"),
    part("roadmap-compare", "Compare my profile with a role or job", "Makes a plan for one career, or for one real job.")
  ]),
  "/learning-roadmap/:id": page("A roadmap", "The topics of one career or technology, in the order to learn them.", "Press \"Start\" at the top. It opens the first topic.", "Tick a topic when you can do what \"You are done when\" says.", [
    part("path-start", "Start", "Opens the topic to learn next.", "[data-help=\"path-start\"]"),
    part("path-map", "Map", "All topics from first to last. Press a name to open it, or its circle to mark it as done."),
    part("path-plan", "Plan by month", "Puts the topics into months, from the hours you have each week."),
    part("path-projects", "Projects for your portfolio", "Things to build with what you learned.")
  ]),
  "/learning-roadmap/careers": page("Plan for a career", "Pick a career or a real job and get the skills in the right order, with something to build at each step.", "Choose a career card.", "Choose a real job to put the skills it asks for first.", [
    part("careerplan-choose", "Choose a career", "Six careers with ready plans."),
    part("careerplan-job", "Or start from a job", "Choose an open job, then \"Make my plan\".")
  ]),
  "/learning-roadmap/courses": page("Free courses", "Full free courses from universities, companies and well-known teachers. They open on their own sites.", "Search for a subject, or choose one above the list.", "Some sites ask you to make a free account there.", [
    part("courses-search", "Search courses", "Type a subject, a teacher or a site.", "main input[type=\"search\"], main input[name=\"q\"]")
  ]),
  "/learning-roadmap/projects": page("Project ideas", "Things to build, from beginner to advanced. A finished project with a public link is strong evidence for employers.", "Choose the career you are building for, then press \"Show\".", "Open a project and use \"Adapt with AI\" to fit it to your own theme.", [
    part("projects-career", "Career", "Shows the projects that practise most of what that career needs.", "main [aria-label=\"Career\"]"),
    part("projects-level", "Beginner", "Choose Beginner, Intermediate or Advanced to match your level.", "Beginner"),
    part("projects-tutorials", "Step-by-step tutorials", "Guides on other sites that take you through a whole build.")
  ]),
  "/workshops": page("Workshops", "Free, hands-on computer science sessions. Some are live, others you can start at any time.", "Choose a subject, then \"Register\" for a live one or \"Start Learning\".", "Press the bookmark to keep a workshop under My Saved.", [
    part("workshops-featured", "Featured workshops", "The next ones and good ones to start with."),
    part("workshops-search", "Search workshops", "Type a subject, or use Filters for the level and dates.", "main input[type=\"search\"]"),
    part("workshops-submit", "Submit workshop", "Add a workshop you know about.")
  ]),
  "/documents": page("CV & Portfolio", "Your CV and portfolio, made from My profile or from rough notes. You can edit every word.", "Press \"Make my CV\" to use what My profile says, or write notes.", "Read it before you share it, because AI can make mistakes.", [
    part("documents-notes", "Your notes", "Write about yourself in your own words. The AI uses only facts from here.", "[data-guide=\"notes\"]"),
    part("documents-generate", "Generate with AI", "Turns your notes into a CV and a portfolio."),
    part("documents-colour", "Colours", "The coloured dots change the colour of your portfolio and of the Modern CV. The last one lets you choose your own.", "[aria-label=\"Accent color\"]"),
    part("documents-cv", "CV", "Shows your CV. You can change its style and download it as a PDF."),
    part("documents-versions", "Versions", "Earlier versions of your CV. You can read one or bring it back.", "Earlier versions"),
    part("documents-profile", "Add to My profile", "Puts what your CV says into My profile. You tick what to add.", "More document tools", "once your CV is saved"),
    part("documents-publish", "Publish website", "Puts your portfolio online at your own address.", "Publish website", "until your portfolio is online. After that the button is \"Manage live site\"")
  ]),
  "/documents/versions": page("CV versions", "Earlier versions of your CV, kept for you while you edit and when you apply for a job.", "Open a version to read it and see what changed since.", "Give a good version a name, so it is always kept.", [
    part("versions-now", "Your CV now", "What your CV looks like today.", "Your CV now", "once you have a CV")
  ]),
  "/cv/saved": page("Simple CV", "A plain CV made from your saved profile. It has no design choices.", "Fill in your profile, then come back.", "For styles and a portfolio, use CV & Portfolio.", [
    part("simplecv-print", "Print / save as PDF", "Choose \"Save as PDF\" in the window that opens.", "Print / save as PDF", "once your profile has a name")
  ]),
  "/portfolio/publication": page("Profile portfolio", "A simple public page made from your saved profile. You choose what it shows.", "Choose a template and tick what to show.", "The CV & Portfolio builder has more design and shows your contact details.", [
    part("simplepage-choose", "Choose a template", "Two layouts for the page.", "1. Choose a template"),
    part("simplepage-publish", "Ready to share?", "Read the preview first. After you publish, anyone with the link can open it.")
  ]),
  "/cv-analysis": page("CV analysis", "See how your saved profile matches one job: a score, what is missing and what to do next.", "Choose a job you saved, or paste any job text.", "The score uses your saved profile, so keep it up to date.", [
    part("analysis-saved", "Saved jobs", "Compare with a job you saved in CareerForge."),
    part("analysis-paste", "Paste a job", "Compare with a job from any other site.")
  ]),
  "/jobs": page("Find opportunities", "Jobs are sorted by how well they fit you. You apply on the employer's own site.", "Search for a job title and look for \"Strong match\".", "Save jobs you like so you can compare them later.", [
    part("jobs-search", "Search", "Type a job title, a skill or a company.", "[aria-label=\"Search opportunities\"]"),
    part("jobs-wants", "What are you looking for?", "Save your fields and places once, and the list puts them first."),
    part("jobs-filters", "Filters", "Narrow the list by place, level, type and remote work.", "[aria-label=\"Region\"]"),
    part("jobs-saved", "Saved only", "Shows only the jobs you saved."),
    part("jobs-first", "A job", "Press the title for details, or the bookmark to save it.", "[data-guide=\"jobs\"] > :first-child")
  ]),
  "/applications": page("My jobs", "Every job you saved or applied for, under what it needs, with one button for the next step.", "Save a job in Find opportunities, or press \"Add a job\" for one you found somewhere else.", "Change the status yourself when something happens. Employers never see this page.", [
    part("tracker-add", "Add a job", "For a job you found somewhere else, such as LinkedIn, WhatsApp or a friend."),
    part("tracker-find", "Find a job", "Opens the job search."),
    part("tracker-job", "A job", "Press the title to open the job: its CV, letter and next step are there.", "main .tracker-row .job-title", "once you saved a job"),
    part("tracker-status", "Status", "Change it to Applied, Interview, Offer or Said no when something happens.", "main [aria-label^=\"Status for\"]", "once you saved a job"),
    part("tracker-insights", "My results", "Shows how many employers reply, and what would help most."),
    part("tracker-week", "This week", "What you sent and heard since Monday, and one thing your results teach.", "[aria-label=\"This week\"]", "once you applied for a job"),
    part("agent-rules", "Your rules and history", "How many practice applications a day, companies to leave out, and everything that was sent or changed.")
  ]),
  "/applications/add": page("Add a job", "Keep a job you found somewhere else. CareerForge reads the text or screenshot and fills in the form, so you only check it.", "Copy the whole text of the job and paste it in the box.", "Add the link on the first line, and the job page remembers where to apply.", [
    part("add-text", "Paste the job here", "The whole text, or the link of a Greenhouse, Lever, Ashby or Workable page.", "#job-text"),
    part("add-picture", "Use a screenshot", "Reads a screenshot, a photo of a poster or a PDF, in English, French or Arabic."),
    part("add-hand", "I’ll type it myself", "Opens the empty form.")
  ]),
  "/applications/:id": page("One job", "Takes you from the first draft to the answer: write, apply, wait, answer. It fits your whole CV to the job and writes the letter, using only facts from your profile and CV. You approve everything.", "Do what the big box says. It always shows the next step.", "CareerForge sends only to practice employers. For a real job, download the CV, copy the letter and apply on the job page.", [
    part("agent-next", "The next step", "The one thing to do now, with its button.", "[aria-labelledby=\"job-next\"]", "unless a text is waiting for you to read it"),
    part("agent-path", "Write, Apply, Wait, Answer", "Shows how far this application has come.", "main ol[aria-label^=\"Where this\"]"),
    part("agent-how", "How did you apply?", "One press after you applied. My results then compares the ways.", "main [aria-label^=\"How did you apply\"]", "after you press \"I applied\", until you answer"),
    part("agent-about", "About this job", "What the posting says and the skills it asks for.")
  ]),
  "/applications/results": page("My results", "Who replies, where your applications stop and what to do next, counted from your own jobs.", "Mark the jobs you applied for as Applied in My jobs.", "With only a few applications the numbers say little. Give it time.", [
    part("insights-tracker", "My jobs", "Where you change the status of a job."),
    part("insights-next", "What to do next", "The most useful next action.", "[aria-labelledby=\"next-title\"]"),
    part("insights-how", "Show details", "Every number, where applications stop, what gets you interviews, and how it is counted.", "Show details", "once you applied for a job")
  ]),
  "/career-assistant": page("AI assistant", "Ask about careers, skills, your CV or this site. Answers name their sources.", "Write your question at the bottom.", "Tick only the parts of your profile you want to share.", [
    part("assistant-write", "Your message", "Write here and press Enter.", "#assistant-input"),
    part("assistant-share", "Share", "Choose what the AI may see about you.", ".chat-chips"),
    part("assistant-sent", "What is sent?", "Says exactly what goes to the AI service.")
  ]),
  "/features": page("All features", "Everything in CareerForge, grouped by what you want to do.", "Choose the group that fits what you need.", "Ctrl K opens the search from any page.", [
    part("features-find", "Find a feature", "Type what you want to do.", "main input")
  ])
};

export const helpParts = new Map(Object.entries(helpPages).flatMap(([href, item]) => item.parts.map(entry => [entry.id, { ...entry, page: href }] as const)));

/** The help entry of an address: "/learning-roadmap/frontend" uses the entry of any roadmap. */
export function helpKey(path: string): string | null {
  if (Object.hasOwn(helpPages, path)) return path;
  if (/^\/applications\/[a-zA-Z0-9_-]+$/.test(path)) return "/applications/:id";
  return /^\/learning-roadmap\/[a-z0-9-]+$/.test(path) && path !== "/learning-roadmap/product" ? "/learning-roadmap/:id" : null;
}
/** Where a link to a part leads. A part of one roadmap or one job has no fixed address, so it leads to the list. */
export const pageOfPart = (id: string) => { const found = helpParts.get(id); return found ? found.page.replace(/\/:id$/, "") : null; };
