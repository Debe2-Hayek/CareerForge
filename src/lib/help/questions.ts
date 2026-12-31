/**
 * Questions students may really type, with the answer that should come. `tuning` was used to choose the limits in ./match.ts;
 * `check` was written before the first measurement and used only to measure. `forAi` must never get a fixed answer.
 */
export type HelpQuestion = [question: string, answers: string];
export const tuning: HelpQuestion[] = [
  ["how do i start", "start"], ["im new what now", "start"], ["is it free??", "free"], ["do i need to pay for the courses", "free"], ["how can i change my password", "password-change"],
  ["i forgot my password", "password-change"], ["delete my account please", "delete-account"], ["who can see my profile", "who-sees"], ["can companies see my data", "who-sees"], ["upload my cv", "profile-cv"],
  ["where can i put my skills", "add-skill"], ["i want to add my university degree", "add-education"], ["how to add an internship to my profile", "add-experience"], ["how do i get verified", "verify-skill"],
  ["what's the difference between verified and reviewed", "badges"], ["where do i upload my certificate", "send-proof"], ["how many questions in the test", "check-format"], ["i failed the check can i redo it", "check-retry"],
  ["which career suits my skills on this site", "find-career"], ["what does critical mean here", "critical"], ["how to begin a roadmap", "start-roadmap"], ["how do i tick a topic", "mark-done"], ["make me a monthly study plan", "month-plan"],
  ["add my courses from university", "add-courses"], ["what if i fail a course", "graduate"], ["make a cv", "make-cv"], ["download cv pdf", "download-cv"], ["how to change cv style", "cv-style"], ["get back my old cv", "cv-old"],
  ["put my portfolio online", "publish"], ["how do i take my website down", "unpublish"], ["where do i find jobs", "find-job"], ["what is a strong match", "job-match"], ["how to save a job", "save-job"], ["how do i apply", "apply"],
  ["are the jobs real", "job-real"], ["write me a cover letter", "cover-letter"], ["how to mark a job as applied", "change-status"], ["no reply from the employer what should i do", "follow-up"], ["what can you do", "robot-can"],
  ["are you a robot or a person", "robot-who"], ["how many messages can i send", "ai-limit"], ["turn on light mode", "dark"], ["stop the animation in the background", "motion"], ["is there an app for iphone", "phone"], ["log me out", "sign-out"]
];
export const check: HelpQuestion[] = [
  ["what am i supposed to do first", "start"], ["does this website cost money", "free"], ["what is this website about", "what-is"], ["reset password", "password-change"], ["can i use a different email address", "email-change"],
  ["remove all my information and close my account", "delete-account|download-data"], ["give me a copy of my data", "download-data"], ["is my information private", "who-sees|privacy"], ["what information goes to the ai", "ai-data"],
  ["can the site read my resume and fill everything", "profile-cv"], ["i want to delete a skill i added", "remove-skill"], ["my changes disappeared after i left the profile page", "save-profile"], ["what to write as headline", "headline"],
  ["i never worked before", "no-experience"], ["where do i enter my toefl result", "add-language"], ["prove that i know python", "verify-skill"], ["when will someone look at my certificate", "review-time"], ["they refused my proof", "proof-rejected"],
  ["is there a timer in the skill test", "check-format"], ["can i pause the test and come back", "check-leave"], ["there is no check for my skill", "check-which"], ["show that my github project is mine", "project-interview"],
  ["send my verified skills to an employer", "share-proof"], ["why is my match only 20%", "score|job-match"], ["which skills are most requested by companies", "demand"], ["i already know html can i skip it", "already-know"],
  ["how many weeks does the roadmap take", "month-plan"], ["erase my progress", "clear-progress"], ["free course for beginners where", "courses"], ["i need an idea for something to build", "projects"], ["where are the events and workshops", "workshops"],
  ["which subject should i register next semester", "which-course"], ["how can i know my graduation date", "graduate"], ["can i change what the ai wrote in my resume", "edit-cv"], ["how do i print my resume", "download-cv"], ["what does ats mean", "cv-style"],
  ["i want one cv for internships and another for jobs", "cv-two"], ["add my picture", "photo"], ["how do i share my portfolio link", "publish|share-proof"], ["my website did not change after i edited it", "publish-update"], ["the ai invented things in my cv", "ai-cv-wrong"],
  ["only show jobs from my field", "job-wants"], ["will you send my application to the company by yourself", "agent-send|apply"], ["where do i write that i got an interview", "change-status"], ["do companies answer me, where do i see it", "insights"], ["does my cv fit this job description", "compare-job"],
  ["where are my previous conversations", "chats"], ["how to hide this robot", "hide-robot"], ["can i get the website in arabic", "language"], ["i found a bug", "human"]
];
/** Career, learning and small-talk messages: a fixed answer about the site would be wrong here. */
export const forAi: string[] = [
  "What is a closure in JavaScript?", "Should I learn React or Vue first?", "How do I prepare for a job interview?", "Explain REST APIs simply", "How do I answer the question about my weaknesses?", "What salary can a junior developer expect in Lebanon?",
  "Is a master's degree worth it for data science?", "How do I center a div?", "I studied business, can I move into tech?", "What does a product manager do all day?", "How do I write a good LinkedIn message to a recruiter?", "What is the difference between SQL and NoSQL?",
  "I feel stuck and I don't know what I want", "How do I learn faster?", "Give me tips for a phone interview", "Is Python good for finance?", "How do I explain a gap in my studies?", "What is machine learning?", "Which programming language should a beginner choose?",
  "How do I deal with rejection?", "What questions should I ask the interviewer?", "Can you improve this sentence: I worked on website", "How do I ask for a higher salary?", "What does a DevOps engineer do?", "thanks", "ok", "hello", "What is Docker used for?",
  "How do I sort a list in Python?", "Should I accept an unpaid internship?", "I love design and coding, which jobs combine both?", "How do I become a data analyst without a degree?", "What is a design pattern?", "Write a poem", "What is the weather today?"
];
