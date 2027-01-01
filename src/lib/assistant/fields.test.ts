import assert from "node:assert/strict";
import { test } from "node:test";
import type { AccountProfile } from "../account/schemas";
import { GUIDED_HINT, asTaskLines, asksToWrite, guided, readField, readMonth, readRecord } from "./fields";
import { withProposals, type Proposal } from "./task-types";
import { guidedTask, readTasks, runTasks, tasksFromAi, type Task, type TaskTools } from "./tasks";
import { reviewText, saysTheSame } from "./review";
import { assistantHandlers, type AssistantAccess } from "./handlers";
import { profileStrength } from "../profile-strength";
import { keepTrue } from "./writing";

const profile: AccountProfile = { name: "Rana Haddad", headline: "Student", location: "", bio: "I like building small websites for local shops.", education: "", project: "", skills: ["HTML", "React"] };
const tools = (about: Partial<AccountProfile> = {}, more: Partial<TaskTools> = {}) => ({
  profile: async () => ({ ...profile, ...about }), skills: async () => ({ ...profile, ...about }).skills,
  strength: async () => profileStrength({ ...profile, ...about }, { education: 0, experience: 1, claims: { proofSent: 0, confirmed: 0 } }),
  history: async () => [{ kind: "experience", title: "Shop assistant", place: "Cedar Books", text: "Shop assistant at Cedar Books, 2024" }],
  savedJobs: async () => [{ id: "a", title: "Web developer", company: "Cedar", status: "Saved" }, { id: "b", title: "Data analyst", company: "Quayo", status: "Applied" }],
  job: async (id: string) => ({ id, title: `Job ${id}`, company: "New" }), learning: async () => ({ started: [], topics: {} }),
  jobs: async () => ({ page: { jobs: [], total: 0, live: 0, demo: 0 }, seeker: null }),
  gaps: async (id: string) => ({ id, title: "Data Analyst", score: 20, gaps: [{ title: "SQL", href: null }] }),
  compare: async () => ({ score: 60, label: "Fair match", skills: [{ name: "React", matched: true }, { name: "Git", matched: false }], steps: [] }), ...more
}) as unknown as TaskTools;
const place = { path: "/account", shown: ["n1"], said: "" };
const run = (text: string, about?: Partial<AccountProfile>, more?: Partial<TaskTools>) => runTasks(readTasks(text) as Task[], tools(about, more), place);

test("a field and its new value are read from plain sentences", () => {
  for (const [text, field, value] of [
    ["change my city to Tripoli", "location", "Tripoli"], ["set my headline to Junior web developer.", "headline", "Junior web developer"], ["update my location: Saida", "location", "Saida"], ["change my name to Rana K. Haddad", "name", "Rana K. Haddad"],
    ["change my about me to I build websites. I love it.", "bio", "I build websites. I love it."], ["I moved to Zahle", "location", "Zahle"], ["change my headline", "headline", ""], ["set my featured project to A shop site in React", "project", "A shop site in React"], ["update my city to Beirut please", "location", "Beirut"], ["my name is Karim Nassar", "name", "Karim Nassar"], ["add my bio: I like maths", "bio", "I like maths"]
  ]) assert.deepEqual(readField(text), { field, value }, text);
  for (const text of ["change my headline to something better", "make my about text sound more professional", "change my password to abc", "change my email to a@b.c", "change my photo", "my name is wrong", "my city is not shown", "I live in hope and coffee because why not", "How do I change my city?"]) assert.equal(readField(text), null, text);
  for (const text of ["write me a better headline", "improve my about text", "Can you rewrite my bio?", "make my headline shorter"]) assert.ok(asksToWrite(text), text);
  for (const text of ["how do I write a good headline?", "What to write as headline", "write me a cover letter", "change my password", "where is my city shown", "give me a new project idea"]) assert.equal(asksToWrite(text), false, text);
});
test("two wishes in one sentence are never mixed up", async () => {
  assert.deepEqual(readTasks("change my city to Tripoli and add SQL to my skills")?.map(task => task.do), ["set_field", "add_skill"]);
  assert.equal(readTasks("change my city to Tripoli and write a better headline"), null, "the AI gets the whole message");
  assert.equal((readTasks("change my about me to I design networks and set up servers") as Task[]).length, 1);
  assert.deepEqual(readTasks("change my headline to Nurse and my city to Saida"), [{ do: "set_field", field: "headline", value: "Nurse" }, { do: "set_field", field: "location", value: "Saida" }]);
  assert.equal((await run("change my name to Lea and my city to Saida")).reply, "Is this right? You can still edit it.", "said once for both");
  const long = `change my about me to ${"I like clear work. ".repeat(20)}`;
  assert.equal(readTasks(long)?.[0].do, "set_field");
  assert.equal(readTasks("a long story ".repeat(20)), null);
});
test("jobs and degrees are read with their months", () => {
  assert.deepEqual(readRecord("add my job as a barista at Cafe Younes from June 2023 to August 2024 to my profile"), { kind: "experience", title: "Barista", place: "Cafe Younes", startDate: "2023-06-01", endDate: "2024-08-01", isCurrent: false });
  assert.deepEqual(readRecord("add my internship at Cedar Studio as web developer since 06/2025"), { kind: "experience", title: "Web developer", place: "Cedar Studio", startDate: "2025-06-01", endDate: null, isCurrent: true });
  assert.deepEqual(readRecord("Add my degree BS Biology at Lebanese University from Sep 2022 to June 2025"), { kind: "education", title: "BS Biology", place: "Lebanese University", startDate: "2022-09-01", endDate: "2025-06-01", isCurrent: false });
  assert.equal(readRecord("add my internship at Murex from June 2025 to August 2025")?.title, "Intern");
  assert.equal(readRecord("I worked as a tutor at Smart Kids")?.startDate, null);
  for (const text of ["add my university degree to my profile", "add React to my skills", "I work hard", "add a photo to my profile"]) assert.equal(readRecord(text), null, text);
  assert.equal(readMonth("2023"), null, "a year alone has no month, and none is invented");
  assert.equal(readMonth("13/2023"), null);
});
test("wordings that failed with the real AI on 1 January 2027", async () => {
  assert.deepEqual(readRecord("i study biology at the lebanese university since october 2024, add this"), { kind: "education", title: "Biology", place: "Lebanese university", startDate: "2024-10-01", endDate: null, isCurrent: true });
  assert.equal(readRecord("I studied biology at LU since 2020 and then moved, add me"), null, "never a sentence inside a name");
  assert.ok((await run("good news!! cedar wants to interview me")).proposals?.[0].do === "set_status"); assert.ok((await run("Quayo offered me the job")).proposals?.[0].do === "set_status");
  assert.equal((await run("my dream is working as a data analyst, whats the way")).proposals?.[0].do, "start_roadmap");
  assert.equal((await run("can you get my cv ready for cedar")).links?.length, 2);
  const shorter = tasksFromAi('Here it is.\n- Prepared: Change your about you text: "I build small websites."', "make it shorter", "write my about me text");
  assert.deepEqual(shorter.tasks, [{ do: "set_field", field: "bio", value: "I build small websites.", ai: true }], "the AI copied the form of the card");
  assert.equal(asTaskLines('Ok\n- Prepared: Change your headline: "Nurse"\n- Prepared: Add SQL to your skills'), "Ok\nTASK set_headline: Nurse\n- Prepared: Add SQL to your skills");
  assert.equal(tasksFromAi("I can't write that.\nHere's a headline from what's there:\nTASK set_headline: X", "what is a headline").text, "I can't write that.");
  for (const text of ["Cedar wants to interview me, how do I prepare?", "nobody wants to interview me?", "my dream is to be happy"]) assert.ok(!(readTasks(text) ?? []).some(task => task.do === "set_status"), text);
});
test("a field is only prepared, with the old words beside the new ones", async () => {
  const city = await run("change my city to Tripoli");
  assert.deepEqual(city.proposals, [{ do: "set_field", field: "location", value: "Tripoli", before: "", label: "Fill in your location" }]);
  assert.equal((await run("change my headline to Student")).proposals, undefined, "nothing to change");
  assert.match((await run("change my headline")).reply, /now "Student"/);
  assert.match((await run(`change my headline to ${"very ".repeat(40)}long`)).reply, /too long/);
  assert.match(withProposals("Ok", city.proposals as Proposal[]), /Fill in your location: "Tripoli"/, "kept in the saved chat");
});
test("text written by the AI may not add skills, numbers, praise or employers", async () => {
  const known = "I like building small websites for local shops.\nSkills: HTML, React\nShop assistant at Cedar Books, 2024", skills = ["HTML", "React"];
  assert.equal(keepTrue("headline", "Aspiring Frontend Developer building with React", known, skills).leftOut, 0);
  for (const bad of ["Certified React expert", "Frontend Developer with 5 years of React", "Python and React developer", "Frontend Developer at Google"]) assert.equal(keepTrue("headline", bad, known, skills).text, "", bad);
  const bio = keepTrue("bio", "I like building small websites for local shops. I increased sales by 40% at Cedar Books. I use React and HTML for websites.", known, skills);
  assert.equal(bio.leftOut, 1); assert.doesNotMatch(bio.text, /40/);
  const ai = (answer: string, message: string, earlier = "") => runTasks(tasksFromAi(answer, message, earlier).tasks, tools(), { ...place, said: message });
  assert.equal((await ai("TASK set_headline: Aspiring frontend developer building with React", "write a better headline")).proposals?.[0].do, "set_field");
  assert.equal((await ai("TASK set_headline: Certified Kubernetes expert", "write a better headline")).proposals, undefined);
  assert.equal((await ai("TASK set_location: Paris", "make my profile better")).proposals, undefined, "a city the student never named");
  assert.equal(tasksFromAi("TASK set_headline: X developer", "what is a headline").tasks.length, 0, "nobody asked for a change");
  assert.equal(tasksFromAi("TASK set_headline: React developer", "shorter please", "write a better headline").tasks.length, 1);
  assert.equal((await ai("TASK add_experience: Manager | Google | June 2020 | now", "add my job")).proposals, undefined, "an employer the student never named");
  const barista = await ai("TASK add_experience: Barista | Cafe Younes | June 2020 | now", "i was barista for cafe younes please add");
  assert.ok(barista.proposals?.[0].do === "add_record" && barista.proposals[0].startDate === null, "an invented year is dropped");
});
test("the guided way asks for one empty field after the other", async () => {
  const first = await run("fill my profile with me");
  const ask = (field: string) => `${guided.find(item => item.field === field)!.ask} ${GUIDED_HINT}`;
  assert.ok(first.reply.endsWith(ask("location")), "name and headline are there already");
  const answer = guidedTask("Tripoli", first.reply) as Task, second = await runTasks([answer], tools(), place);
  assert.equal(second.proposals?.[0].do === "set_field" && second.proposals[0].value, "Tripoli");
  assert.ok(second.reply.endsWith(ask("education")));
  const skipped = await runTasks([guidedTask("skip", second.reply) as Task], tools(), place);
  assert.equal(skipped.proposals, undefined); assert.ok(skipped.reply.endsWith(ask("project")), "the about text is there already");
  const last = await runTasks([guidedTask("Excel, SQL and teamwork", ask("skills")) as Task], tools(), place);
  assert.deepEqual(last.proposals?.map(item => item.do === "add_skill" && item.skill), ["Excel", "SQL", "Teamwork"]); assert.match(last.reply, /last question/);
  assert.equal(guidedTask("stop", first.reply), "stop");
  for (const text of ["what do you mean?", "add SQL to my skills", "why do you need that"]) assert.equal(guidedTask(text, first.reply), null, text);
  assert.equal(guidedTask("Tripoli", "Hello"), null);
  assert.match((await run("fill in my profile", { location: "a", education: "b", project: "c", skills: ["a", "b", "c"] })).reply, /Every part/);
});
test("the tracker follows what the student says, and an unknown job goes to the AI", async () => {
  for (const [text, id, status] of [["I applied to the Cedar job", "a", "Applied"], ["mark my application at Quayo as interview", "b", "Interview"], ["I got an interview at Quayo", "b", "Interview"], ["Quayo rejected me", "b", "Rejected"], ["mark the web developer job as offer", "a", "Offer"]]) {
    const { proposals } = await run(text); assert.ok(proposals?.[0].do === "set_status" && proposals[0].jobId === id && proposals[0].status === status, `${text}: ${JSON.stringify(proposals)}`);
  }
  assert.equal((await run("I applied to Google")).reply, "");
  for (const text of ["I applied to many jobs", "I applied to a job, what now?", "apply to the Cedar job for me", "mark HTML as done"]) assert.notEqual(readTasks(text)?.[0].do, "set_status", text);
});
test("skills can be taken off, a job prepared and a career planned", async () => {
  assert.deepEqual((await run("remove reactjs from my skills")).proposals, [{ do: "remove_skill", skill: "React", label: "Remove React from your skills" }]);
  assert.match((await run("remove Java from my profile")).reply, /not on your profile/);
  const cedar = await run("prepare me for the Cedar job");
  assert.match(cedar.reply, /match 60%[\s\S]*Not on your profile yet: Git/); assert.equal(cedar.links?.[0].href, "/application-agent?job=a"); assert.equal(cedar.proposals, undefined);
  assert.equal((await run("tailor my cv for the first one")).proposals?.[0].do, "save_job", "a found job is saved first");
  const plan = await run("help me become a data analyst");
  assert.match(plan.reply, /a Data Analyst. You are at 20%[\s\S]*Learn first: SQL/); assert.equal(plan.proposals?.[0].do, "start_roadmap");
  assert.equal((await run("I want to be happy")).reply, "");
  for (const text of ["prepare me for an interview", "help me prepare for my exam", "How do I become a data analyst without a degree?", "delete my account", "write me a cover letter"]) assert.equal(readTasks(text), null, text);
});

const ask = async (text: string, answer: string | Error, { about, share = true, limited = false }: { about?: Partial<AccountProfile>; share?: boolean; limited?: boolean } = {}) => {
  const calls: { user: string }[] = [], me = { ...profile, ...about };
  const access: AssistantAccess = { tasks: tools(about), runs: { reserve: async () => limited ? { status: "limited", retryAfter: 60 } : { status: "reserved", runId: "r", remaining: 7 }, finish: async () => {} } as AssistantAccess["runs"],
    data: async () => ({ headline: me.headline, location: me.location, bio: me.bio, skills: [], experience: [], education: [], careers: [] }) };
  const { POST } = assistantHandlers(async () => access, () => ({ service: "openrouter", provider: { complete: async request => { calls.push(request); if (answer instanceof Error) throw answer; return { model: "m", content: answer }; } } }));
  const response = await POST(new Request("http://localhost/api", { method: "POST", headers: { Origin: "http://localhost", "Content-Type": "application/json" }, body: JSON.stringify({ messages: [{ role: "user", content: text }], page: "/account", context: { profile: share, history: share, careers: share } }) }));
  return { calls, status: response.status, body: await response.json() as { reply: string; remaining: number | null; proposals?: Proposal[] } };
};
test("a wish for a better profile is understood in many wordings", () => {
  for (const text of ["make my profile better", "Can you improve my profile please?", "help me make my profile look more professional", "fix my profile", "my profile is weak, help", "make my profile stand out"]) assert.deepEqual(readTasks(text), [{ do: "review_profile", write: true }], text);
  for (const text of ["how can I make my profile better?", "check my profile", "is my profile good enough?", "how good is my profile", "what should I improve in my profile?", "what's wrong with my profile?"]) assert.deepEqual(readTasks(text), [{ do: "review_profile", write: false }], text);
  for (const text of ["who can see my profile", "is my profile private?", "fix my profile picture", "delete my profile", "fill my profile with me", "check my profile against the Cedar job", "why is my profile only 15 percent?", "make my cv better"]) assert.ok(!(readTasks(text) ?? []).some(task => task.do === "review_profile"), text);
  assert.deepEqual(readTasks("make my profile better and add SQL to my skills")?.map(task => task.do), ["review_profile", "add_skill"]);
});
test("the advice for a better profile comes from the profile, and the AI only writes texts", async () => {
  const good = await ask("make my profile better", "You should add your Google job!\nTASK set_headline: Aspiring frontend developer building with React\nTASK set_about: I like building small websites for local shops. I led 40 engineers.\nTASK set_location: Paris");
  assert.match(good.body.reply, /^Your profile is at 40%\. Do these next, in this order:\n1\. Your headline is only "Student"[\s\S]*add 1 more that you have[\s\S]*Add your degree[\s\S]*fill my profile with me/);
  assert.doesNotMatch(good.body.reply, /Google/, "the AI's own advice is not shown");
  assert.deepEqual(good.body.proposals?.map(item => item.do === "set_field" && item.field), ["headline"], "the invented result is cut, which leaves the old text, and no city is added");
  assert.equal(good.body.remaining, 7); assert.equal(good.calls.length, 1);
  for (const [name, result] of Object.entries({ broken: await ask("make my profile better", new Error("down")), limit: await ask("improve my profile", "x", { limited: true }), private: await ask("improve my profile", "x", { share: false }), invented: await ask("improve my profile", "TASK set_headline: Certified Kubernetes expert") })) {
    assert.equal(result.status, 200, name); assert.match(result.body.reply, /^Your profile is at 40%/, name); assert.equal(result.body.proposals, undefined, name);
    if (name === "private" || name === "limit") assert.equal(result.calls.length, 0, name);
  }
  const question = await ask("how can I make my profile better?", "x"); assert.equal(question.calls.length, 0, "a question costs nothing"); assert.match(question.body.reply, /40%/);
  const bare = await ask("make my profile better", "x", { about: { bio: "", skills: [], headline: "" } }); assert.match(bare.body.reply, /Add a headline/);
  const understood = await ask("my profile page looks so sad, do something", "Sure.\nTASK review_profile: all"); assert.match(understood.body.reply, /^Your profile is at 40%/); assert.equal(understood.calls.length, 2, "one to understand, one to write");
});
test("a new text must say something new, and a full score still names what is empty", async () => {
  for (const [before, after, same] of [["Business student moving to web development", "Business student moving into web development", true], ["Web developer", "Web Developer.", true], ["Business student moving to web development", "Business student moving into web development | HTML, CSS, React", false], ["Student", "Nursing student", false], ["", "Nursing student", false], ["C developer", "C++ and C# developer", false]] as const) assert.equal(saysTheSame(before, after), same, after);
  const about = { headline: "Business student building small websites" };
  const twin = await ask("make my profile better", "TASK set_headline: Business student, building small websites\nTASK set_about: I like building small websites for local shops. I worked as a shop assistant at Cedar Books.", { about });
  assert.deepEqual(twin.body.proposals?.map(item => item.do === "set_field" && item.field), ["bio"]); assert.match(twin.body.reply, /wrote a new text from/);
  const none = await ask("make my profile better", "TASK set_headline: Business student, building small websites", { about });
  assert.equal(none.body.proposals, undefined); assert.match(none.body.reply, /can stay as they are/);
  const skills = await ask("make my profile better", "TASK set_headline: Business student moving into web development | HTML, React", { about: { headline: "Business student moving to web development" } });
  assert.ok(skills.body.proposals?.[0].do === "set_field" && skills.body.proposals[0].value.endsWith("| HTML, React"), "listed skills pass the fact check");
  const full = { ...profile, location: "Beirut", headline: "Aspiring web developer", skills: ["a", "b", "c"] }, score = (me: AccountProfile) => profileStrength(me, { education: 1, experience: 1, claims: { proofSent: 1, confirmed: 1 } });
  assert.match(reviewText(full, score(full)), /^Your profile is at 100%\. One thing would still help:\n1\. Describe one project/);
  const done = { ...full, project: "A shop site", education: "BBA" }; assert.match(reviewText(done, score(done)), /Every part is filled in/);
});
