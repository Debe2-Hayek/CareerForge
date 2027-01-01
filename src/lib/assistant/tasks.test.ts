import assert from "node:assert/strict";
import { test } from "node:test";
import type { CatalogJob } from "../tracker/schemas";
import { findRoadmap, readTasks, runTasks, tasksFromAi, type Task, type TaskTools } from "./tasks";

const said = (text: string) => { const tasks = readTasks(text); return tasks && tasks.map(task => task.do === "add_skill" ? `skill ${task.skills.join("+")}` : task.do === "start_roadmap" ? `roadmap ${task.name}` : task.do === "mark_topic" ? `${task.state} ${task.topic}` : task.do === "save_job" ? `save ${task.which}` : task.do === "find_jobs" ? `find ${task.words}|${Object.entries(task.filters).filter(([name]) => name !== "search").map(([name, value]) => `${name}=${value}`).join(",")}` : task.do === "compare_job" ? `compare ${task.job}` : task.do === "missing_skills" ? `missing ${task.career ?? "-"}` : task.do).join("; "); };

test("plain requests become tasks", () => {
  for (const [text, want] of [
    ["add React to my skills", "skill React"], ["Please add python and sql to my profile", "skill Python+SQL"], ["can you add communication to my skills?", "skill Communication"], ["add skill Docker", "skill Docker"], ["put Excel in my skills please", "skill Excel"],
    ["add C++ to my skills", "skill C++"], ["add node.js, k8s and postgres to my skills", "skill Node.js+Kubernetes+PostgreSQL"],
    ["start the frontend roadmap", "roadmap frontend"], ["I want to start learning data analysis", "roadmap data analysis"], ["open the Python path", "roadmap python"], ["lets begin with the cyber security one", "roadmap cyber security"], ["start with the basics", null],
    ["mark HTML as done", "completed html"], ["i finished learning git", "completed git"], ["I already know HTTP", "known http"], ["set the topic DNS as learning", "in_progress dns"],
    ["find marketing internships in Lebanon", "find marketing|region=lebanon,type=Internship"], ["show me remote frontend jobs", "find frontend|mode=Remote"], ["looking for a part time job in Beirut", "find |region=lebanon,type=Part-time"], ["find me jobs that match my profile", "find |"],
    ["I want a junior accountant job in Dubai", "find accountant dubai|region=mena,level=entry"], ["save the first one", "save 1"], ["save the first and third", "save 1,3"], ["save all of them", "save all"], ["save this job", "save "],
    ["what am I missing?", "missing -"], ["What should I learn next?", "missing -"], ["which skills should I learn first?", "missing -"], ["which skills am I missing for data analyst", "missing data analyst"], ["what skills do I need to become a backend developer?", "missing backend developer"], ["show my gaps", "missing -"],
    ["compare me with the QUAYO job", "compare quayo job"], ["what should I do next?", "next_step"], ["what's my next step", "next_step"],
    ["add React and start the frontend roadmap", null], ["add React to my skills and start the frontend roadmap", "skill React; roadmap frontend"], ["find data jobs then add SQL to my skills", "find data|; skill SQL"]
  ] as const) assert.equal(said(text), want, text);
});
test("questions and other wishes are not tasks", () => {
  for (const text of ["How do I add a skill to my profile?", "Where do I start a roadmap?", "add my university degree to my profile", "add a photo to my profile", "add it to my skills", "should I start the frontend roadmap?", "delete my account", "change my password", "apply to this job for me", "publish my portfolio",
    "mark my skill as verified", "What is React?", "I know nothing about programming, is that a problem?", "find my saved jobs", "How do I find a job?", "thanks", "add <script>alert(1)</script> to my skills".repeat(8)]) {
    const tasks = readTasks(text);
    assert.ok(tasks === null || tasks[0].do === "mark_topic", `${text}: ${JSON.stringify(tasks)}`);
  }
});
test("a roadmap is found by its everyday name", () => {
  for (const [name, id] of [["frontend", "frontend"], ["front end", "frontend"], ["Backend Developer", "backend"], ["full stack", "full-stack"], ["react", "react"], ["data analyst", "data-analyst"], ["JS", "javascript"], ["python", "python"]]) { const found = findRoadmap(name); assert.ok(found && !Array.isArray(found) && found.id === id, `${name}: ${Array.isArray(found) ? found.map(item => item.id) : found?.id}`); }
  assert.equal(findRoadmap("underwater basket weaving"), null);
});

const job = (id: string, title: string): CatalogJob => ({ id, title, company: "Cedar", initials: "C", location: "Beirut", mode: "Remote", type: "Full-time", skills: ["React", "SQL"], description: "", color: "", isActive: true, isFictional: false, source: "x", region: "lebanon", sourceUrl: null, applyUrl: null, seniority: null, level: "entry", salaryText: null, publishedAt: null, expiresAt: null, fetchedAt: null, matched: ["React"], closeness: 0.7, fit: 80 });
const tools = (change: Partial<TaskTools> = {}): TaskTools => ({
  strength: async () => ({ percent: 0, steps: [] }),
  profile: async () => ({ name: "Rana Haddad", headline: "Student", location: "", bio: "I like building small websites for local shops.", education: "", project: "", skills: ["React"] }), history: async () => [{ kind: "experience", title: "Shop assistant", place: "Cedar Books", text: "Shop assistant at Cedar Books, 2024" }],
  skills: async () => ["React"], jobs: async () => ({ page: { jobs: [job("a", "Web developer"), job("b", "Data analyst")], total: 2, live: 2, demo: 0 }, seeker: { goal: 1, field: null, preferences: { fields: [], regions: [], modes: [], types: [] }, known: true } }),
  savedJobs: async () => [{ id: "a", title: "Web developer", company: "Cedar", status: "Saved" }], job: async id => ({ id, title: `Job ${id}`, company: "Cedar" }),
  gaps: async id => ({ id: id ?? "frontend", title: "Frontend Developer", score: 20, gaps: [{ title: "HTTP", href: "/x" }] }), compare: async () => null, nextStep: async () => null, learning: async () => ({ started: [], topics: {} }), ...change
});
const run = (text: string, change?: Partial<TaskTools>, place = { path: "/dashboard", shown: ["a", "b"] }) => runTasks(readTasks(text) as Task[], tools(change), place);

test("a change is only proposed, with everything the page needs to save it", async () => {
  const skill = await run("add ReactJS and SQL to my skills");
  assert.deepEqual(skill.proposals, [{ do: "add_skill", skill: "SQL", label: "Add SQL to your skills" }]);
  assert.match(skill.reply, /React is already there/);
  const roadmap = await run("start the frontend roadmap");
  assert.equal(roadmap.proposals?.[0].do === "start_roadmap" && roadmap.proposals[0].courseId, "frontend");
  assert.equal((await run("start the frontend roadmap", { learning: async () => ({ started: ["frontend"], topics: {} }) })).proposals, undefined);
  const saved = await run("save all of them");
  assert.deepEqual(saved.proposals?.map(item => item.do === "save_job" && item.jobId), ["b"], "the one already saved is left out");
  assert.equal((await run("save the third one")).proposals, undefined);
});
test("a topic is looked for on the open roadmap first, then in the started ones", async () => {
  const here = await run("mark HTTP as done", {}, { path: "/learning-roadmap/frontend", shown: [] });
  assert.ok(here.proposals?.[0].do === "mark_topic" && here.proposals[0].courseId === "frontend");
  assert.match((await run("mark HTTP as done")).reply, /haven't started a roadmap/);
  assert.match((await run("mark juggling as done", { learning: async () => ({ started: ["frontend"], topics: {} }) })).reply, /don't see a topic called "juggling"/);
});
test("looking things up needs no confirmation, and a failing part says so", async () => {
  const jobs = await run("find web jobs");
  assert.equal(jobs.jobs?.length, 2);
  assert.match(jobs.jobs![0].fit!, /match: 1 of 2 skills: React/);
  assert.equal(jobs.proposals, undefined);
  assert.match((await run("find web jobs", { jobs: async () => { throw new Error("down"); } })).reply, /could not reach/);
  assert.match((await run("what am I missing?")).reply, /1\. HTTP/);
});
test("tasks named by the AI pass the same checks; anything else on a task line disappears", () => {
  const { text, tasks } = tasksFromAi("Good idea.\nTASK add_skill: React\nTASK delete_account: yes\nTASK start_roadmap: Data Analyst\nTASK add_skill: my university degree", "add React and let's start data analysis");
  assert.equal(text, "Good idea.");
  assert.deepEqual(tasks, [{ do: "add_skill", skills: ["React"] }, { do: "start_roadmap", name: "Data Analyst" }]);
  // Seen with the real AI on 31 December 2026: tasks nobody asked for.
  for (const [answer, message] of [["TASK mark_topic: DNS", "I don't get what DNS does"], ["TASK mark_topic: DNS", "I don't know what DNS is"], ["TASK start_roadmap: Graduation simulator", "if i skip databases this term what happens"], ["TASK start_roadmap: Frontend", "Should I learn React or Vue first?"]]) assert.deepEqual(tasksFromAi(answer, message).tasks, [], message);
  assert.equal(tasksFromAi("TASK add_skill: Figma", "my skills should also contain figma pls").tasks.length, 1);
});
