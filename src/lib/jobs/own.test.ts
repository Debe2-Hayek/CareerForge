import assert from "node:assert/strict";
import test from "node:test";
import { createFakeProvider, type AiProvider } from "../ai/provider";
import { AiLimitError, type AiRunStore } from "../ai/runner";
import { applyTarget, asksMoney, contactIn, emptyOwnJob, onlyLink, ownJobSchema, type OwnJob } from "./own";
import { OwnJobError, ownJobHandlers, readJobHandler, type OwnJobAccess } from "./own-handlers";
import { aiJobSchema, placeOf, readJob } from "./read-job";
import { boardOf, readLink } from "./read-link";

const today = "2027-01-02";
const message = `🚨 We are hiring!! 🚨
Junior Frontend Developer at Cedar Labs, Beirut (hybrid)
We need React, TypeScript and Git. Odoo is a plus.
Full-time, 800-1,200$ per month.
Send your CV to jobs@cedarlabs.example before 15 January.`;
const said = (over: object = {}) => aiJobSchema.parse({ isJob: true, title: "Junior Frontend Developer", company: "Cedar Labs", location: "Beirut, Lebanon", mode: "Hybrid", type: "Full-time", level: "entry", salary: "800-1,200$ per month", lastDay: "2027-01-15", skills: ["React", "Odoo", "Docker"], ...over });

test("a chat message becomes a filled form; what the text does not say is not kept", () => {
  const { job, missing, notes, ai } = readJob(said(), { text: message, today });
  assert.deepEqual({ ...job, description: "" }, { ...emptyOwnJob, title: "Junior Frontend Developer", company: "Cedar Labs", location: "Beirut", mode: "Hybrid", type: "Full-time", level: "entry", salary: "800-1,200$ per month", lastDay: "2027-01-15",
    apply: "jobs@cedarlabs.example", skills: ["TypeScript", "React", "Git", "Odoo"] });
  assert.equal(job.description, message);
  assert.deepEqual([missing, notes, ai], [[], [], true]);
  const invented = readJob(said({ title: "Senior Cloud Architect", company: "Google", location: "Dubai", mode: "Remote", type: "Contract", salary: "5000$", lastDay: "2027-01-20" }), { text: message, today });
  assert.deepEqual([invented.job.company, invented.job.location, invented.job.salary, invented.job.lastDay, invented.job.mode, invented.job.type], ["", "", "", "", "Hybrid", "Full-time"]);
  assert.deepEqual(invented.missing, ["company", "location"]);
});

test("without AI the rules still find the title, the skills and the contact", () => {
  const { job, missing, ai } = readJob(null, { text: message, today });
  assert.equal(ai, false); assert.match(job.title, /Frontend Developer/); assert.deepEqual(job.skills, ["TypeScript", "React", "Git"]);
  assert.deepEqual([job.mode, job.type, job.level, job.apply], ["Hybrid", "Full-time", "entry", "jobs@cedarlabs.example"]);
  assert.deepEqual(missing, ["company", "location"]);
});

test("Arabic text with Arabic digits is read and is no reason for a warning", () => {
  const text = "مطلوب مطور ويب في شركة النور، بيروت\nالخبرة: React و Node.js\nدوام كامل\nآخر موعد للتقديم ١٥ كانون الثاني\nواتساب ٠٣ ١٢٣ ٤٥٦";
  const { job, notes } = readJob(said({ title: "مطور ويب", company: "شركة النور", location: "بيروت", mode: "Not specified", level: "", salary: "", skills: ["React", "Node.js"] }), { text, today });
  assert.deepEqual([job.title, job.company, job.location, job.type, job.lastDay, job.apply], ["مطور ويب", "شركة النور", "بيروت", "Full-time", "2027-01-15", "https://wa.me/9613123456"]);
  assert.deepEqual(notes, []);
  assert.match(job.description, /٠٣/, "the text itself is kept as it was");
});

test("scams, closed jobs and other professions are pointed out", () => {
  assert.ok(asksMoney("Pay 50$ to reserve your seat")); assert.ok(asksMoney("A registration fee of 20 USD applies")); assert.ok(asksMoney("Send us your bank account details"));
  assert.ok(!asksMoney("Salary: 900$ per month, paid in fresh dollars")); assert.ok(!asksMoney("No registration fee. Training is free of charge.")); assert.ok(!asksMoney("You will build bank account pages and password reset"));
  const nurse = readJob(said({ title: "Registered Nurse", lastDay: "2026-12-15", skills: [] }), { text: `Registered Nurse at Cedar Labs, Beirut. Apply before 15 December. Pay 20$ to apply.`, today });
  assert.deepEqual(nurse.notes, ["asks_money", "not_computer", "past"]);
  assert.deepEqual(readJob(said({ isJob: false, title: "" }), { text: "Happy new year to all of our followers and friends!", today }).notes, ["not_a_job"]);
});

test("where to apply: a link, an address or a WhatsApp number", () => {
  assert.equal(contactIn("Apply: https://acme.example/careers/12). Follow https://instagram.com/acme"), "https://acme.example/careers/12");
  assert.equal(contactIn("https://instagram.com/acme and https://acme.example/jobs/1"), "https://acme.example/jobs/1");
  assert.equal(contactIn("WhatsApp 71/123 456"), "https://wa.me/96171123456"); assert.equal(contactIn("WhatsApp: +971 50 123 4567"), "https://wa.me/971501234567");
  assert.equal(contactIn("Call 01 234 567"), ""); assert.equal(contactIn("Founded in 2019, 1200 people"), "");
  assert.deepEqual(applyTarget("mailto:hr@acme.example"), { email: "hr@acme.example" }); assert.deepEqual(applyTarget("http://acme.example/a"), { url: "https://acme.example/a" });
  for (const bad of ["javascript:alert(1)", "hr at acme", "https://user:pass@acme.example", "localhost", ""]) assert.equal(applyTarget(bad), null, bad);
  assert.equal(onlyLink(" https://www.linkedin.com/jobs/view/1 "), "https://www.linkedin.com/jobs/view/1"); assert.equal(onlyLink("https://a.example b"), null); assert.equal(onlyLink("React"), null);
});

test("the form refuses what the database could not keep", () => {
  const job: OwnJob = { ...emptyOwnJob, title: "Web developer", company: "Cedar Labs", description: "Build pages." };
  assert.ok(ownJobSchema.safeParse(job).success);
  for (const bad of [{ title: "" }, { company: " " }, { apply: "javascript:alert(1)" }, { lastDay: "2027-02-30" }, { description: "" }, { mode: "Moon" }, { owner_id: "x" }, { skills: Array(26).fill("a") }]) assert.ok(!ownJobSchema.safeParse({ ...job, ...bad }).success, JSON.stringify(bad).slice(0, 60));
  assert.deepEqual(placeOf({ ...job, location: "Beirut, Lebanon" }), { field: "software", region: "lebanon" }); assert.equal(placeOf({ ...job, location: "جونية" }).region, "lebanon"); assert.equal(placeOf({ ...job, location: "Mkalles, Liban" }).region, "lebanon"); assert.deepEqual(placeOf({ ...job, title: "Chef", location: "Paris" }), { field: "", region: "" });
});

test("only known job boards are opened, and only through their own interface", async () => {
  for (const link of ["https://www.linkedin.com/jobs/view/1", "https://develeb.org/jobs/x", "http://169.254.169.254/latest", "https://boards.greenhouse.io.evil.example/a/jobs/1", "https://jobs.lever.co/only-company", "https://jobs.lever.co/..%2f..%2fx/1", "nonsense"]) {
    assert.equal(boardOf(link), null, link);
    assert.equal(await readLink(link, async () => { throw new Error("must not be called"); }), null);
  }
  const asked: string[] = [], reply = (body: unknown) => async (url: string) => { asked.push(url); return body; };
  const green = await readLink("https://job-boards.greenhouse.io/acme/jobs/77?gh_src=x", reply({ title: "Data Engineer", company_name: "Acme", location: { name: "Beirut, Lebanon" }, content: "&lt;p&gt;Build pipelines &amp;amp; models&lt;/p&gt;&lt;ul&gt;&lt;li&gt;SQL&lt;/li&gt;&lt;/ul&gt;" }));
  assert.equal(asked[0], "https://boards-api.greenhouse.io/v1/boards/acme/jobs/77"); assert.deepEqual([green!.known.title, green!.known.company, green!.known.location], ["Data Engineer", "Acme", "Beirut, Lebanon"]);
  assert.match(green!.text, /^Build pipelines & models\n• ?SQL$/);
  const ashby = await readLink("https://jobs.ashbyhq.com/acme-labs/abc", reply({ jobs: [{ id: "abc", title: "QA Engineer", employmentType: "FullTime", workplaceType: "OnSite", descriptionHtml: "<p>Test our product every day.</p>" }] }));
  assert.deepEqual([ashby!.known.company, ashby!.known.type, ashby!.known.mode], ["Acme Labs", "Full-time", "On-site"]);
  assert.equal(await readLink("https://jobs.ashbyhq.com/acme/gone", reply({ jobs: [] })), null, "a job that left the board");
  const work = await readLink("https://apply.workable.com/acme/j/AB12/", reply({ name: "Acme", jobs: [{ shortcode: "AB12", title: "IT Support", telecommuting: true, city: "Beirut", country: "Lebanon", description: "<p>Help people with their computers.</p>" }] }));
  assert.deepEqual([work!.known.mode, work!.known.location, work!.known.apply], ["Remote", "Beirut, Lebanon", "https://apply.workable.com/acme/j/AB12/"]);
});

const ORIGIN = "http://localhost";
const runs: AiRunStore = { reserve: async () => ({ status: "reserved", runId: "r", remaining: 1 }), finish: async () => {} };
const access = (over: Partial<OwnJobAccess> = {}): OwnJobAccess => ({ userId: "u", runs, prepare: async () => null, same: async () => null, save: async id => id ?? "own-new", ...over });
const call = (body: unknown, headers: Record<string, string> = {}) => new Request(`${ORIGIN}/api/v1/jobs/read`, { method: "POST", headers: { Origin: ORIGIN, host: "localhost", "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
const reader = (over: Partial<Parameters<typeof readJobHandler>[1]> = {}, who: OwnJobAccess | null = access()) => readJobHandler(async () => who, { provider: createFakeProvider, link: async () => null, picture: async () => "", limit: () => 0, today: () => today, ...over });

test("reading: text, links, pictures and every way it can fail", async () => {
  const text = "Title: Backend Developer\nCompany: Cedar Labs\nPlace: Beirut\nSkills: Node.js, Odoo\nApply at https://cedar.example/jobs/9";
  const good = await (await reader()(call({ text }))).json();
  assert.deepEqual([good.job.title, good.job.company, good.job.salary, good.job.skills, good.job.apply, good.ai], ["Backend Developer", "Cedar Labs", "", ["JavaScript", "Node.js", "Odoo"], "https://cedar.example/jobs/9", true], "the invented salary and skill are gone");
  const withLink = await (await reader()(call({ text: `https://www.linkedin.com/jobs/view/55\n\n${text}` }))).json();
  assert.equal(withLink.job.apply, "https://www.linkedin.com/jobs/view/55", "the link on the first line is where the job was found"); assert.match(withLink.job.description, /^Title:/);
  const code = async (response: Promise<Response>) => { const answer = await response; return [answer.status, (await answer.json()).error?.code]; };
  assert.deepEqual(await code(reader()(call({ text: "https://www.linkedin.com/jobs/view/1" }))), [422, "LINK_UNREADABLE"]);
  assert.deepEqual(await code(reader({ link: async () => { throw new Error("down"); } })(call({ text: "https://jobs.lever.co/a/b" }))), [422, "LINK_UNREADABLE"]);
  assert.deepEqual(await code(reader()(call({ text: "React dev" }))), [400, "TOO_SHORT"]); assert.deepEqual(await code(reader()(call({ text, more: 1 }))), [400, "INVALID_INPUT"]);
  assert.deepEqual(await code(reader({}, null)(call({ text }))), [401, "UNAUTHORIZED"]); assert.deepEqual(await code(reader()(call({ text }, { "sec-fetch-site": "cross-site" }))), [403, "FORBIDDEN"]);
  assert.deepEqual(await code(reader({ limit: () => 9 })(call({ text }))), [429, "RATE_LIMITED"]);
  const broken: AiProvider = { complete: async () => { throw new Error("down"); } }, real = console.error;
  console.error = () => {};
  try { for (const provider of [() => null, () => broken]) { const answer = await (await reader({ provider })(call({ text }))).json(); assert.deepEqual([answer.ai, answer.job.title], [false, "Backend Developer"]); } } finally { console.error = real; }
  const full = access({ runs: { reserve: async () => { throw new AiLimitError("AI_DAILY_LIMIT", "x"); }, finish: async () => {} } });
  assert.equal((await (await reader({}, full)(call({ text }))).json()).ai, false, "a used-up daily limit does not stop anybody");

  const upload = async (bytes: Uint8Array, tools = {}) => { const form = new FormData(); form.set("file", new File([bytes as BlobPart], "a.png")); const made = new Response(form), body = await made.arrayBuffer(); return reader(tools)(new Request(`${ORIGIN}/x`, { method: "POST", headers: { Origin: ORIGIN, host: "localhost", "content-type": made.headers.get("content-type")!, "content-length": String(body.byteLength) }, body })); };
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
  const seen = await (await upload(png, { picture: async () => text })).json();
  assert.deepEqual([seen.job.title, seen.notes], ["Backend Developer", ["picture"]]);
  assert.deepEqual(await code(upload(png, { picture: async () => "x" })), [422, "PICTURE_UNREADABLE"]); assert.deepEqual(await code(upload(new TextEncoder().encode("<svg/>"))), [400, "UNSUPPORTED_FILE"]);
});

test("saving: adds, puts back, edits, and never takes an id that is not an own job", async () => {
  const job = { ...emptyOwnJob, title: "Web developer", company: "Cedar Labs", description: "Build pages." }, id = `own-${"a".repeat(24)}`, saved: (string | null)[] = [];
  const handlers = ownJobHandlers(async () => access({ save: async given => { saved.push(given); return given ?? id; } }), () => 0);
  assert.equal((await handlers.POST(call({ job }))).status, 201); assert.equal((await handlers.POST(call({ id, job }))).status, 201); assert.equal((await handlers.PUT(call({ job }), id)).status, 200);
  assert.deepEqual(saved, [null, id, id]);
  assert.equal((await handlers.PUT(call({ job }), "1")).status, 400); assert.equal((await handlers.POST(call({ id: "wk-1", job }))).status, 400);
  const wrong = await handlers.POST(call({ job: { ...job, title: "" } }));
  assert.equal(wrong.status, 400); assert.equal((await wrong.json()).error.fields.title, "Write the job title.");
  const fails = (error: Error) => ownJobHandlers(async () => access({ save: async () => { throw error; } }), () => 0).POST(call({ job })).then(answer => answer.status);
  assert.deepEqual([await fails(new OwnJobError("FULL")), await fails(new OwnJobError("GONE")), await fails(new Error("x"))], [409, 404, 503]);
});
