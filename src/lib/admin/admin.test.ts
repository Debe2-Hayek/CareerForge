import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { adminHandlers, AdminError, type AdminAccess } from "./handlers";
import { blankJob, jobErrors, jobFieldsSchema, searchTerm, type JobDraft } from "./jobs";
import { actions, areaIcons, areas, logText } from "./log";
import { sourceSchema, tiersFor } from "./sources";
import { share, topFields, usage, type Statistics } from "./statistics";

const real: JobDraft = { ...blankJob, title: "Junior accountant", company: "Cedar Foods", location: "Beirut, Lebanon", level: "entry", field: "finance", skills: ["Excel"], description: "Keep the books of a small food company and prepare monthly reports.", applyUrl: "https://example.com/jobs/1", expiresAt: "2027-03-01" };
const request = (method: string, body?: unknown, origin = "http://localhost:3000") => new Request("http://localhost:3000/api/v1/admin/jobs", { method, headers: { origin, host: "localhost:3000", "content-type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
const free = (() => false) as unknown as Parameters<typeof adminHandlers>[1];
const access = (calls: string[], change: Partial<AdminAccess> = {}): AdminAccess => ({
  userId: "admin", async saveJob(id, job) { calls.push(`save ${id} ${job.title}`); return id ?? "new"; }, async hideJob(id, hidden) { calls.push(`hide ${id} ${hidden}`); }, async deleteJob(id) { calls.push(`delete ${id}`); },
  async sources() { return []; }, async saveSource(source, enabled, tier) { calls.push(`source ${source} ${enabled} ${tier}`); }, async statistics() { return {} as Statistics; }, async log(area, before) { calls.push(`log ${area} ${before}`); return []; }, ...change
});

test("a real opening needs a safe link and a last day; a practice job needs neither", () => {
  assert.deepEqual(jobErrors(real), {});
  for (const applyUrl of ["", "http://example.com", "javascript:alert(1)", "https://user@example.com/x", "https://localhost/x"]) assert.ok(jobErrors({ ...real, applyUrl }).applyUrl, applyUrl);
  assert.ok(jobErrors({ ...real, expiresAt: "" }).expiresAt);
  assert.deepEqual(jobErrors({ ...real, practice: true, applyUrl: "", expiresAt: "" }), {});
  const empty = jobErrors(blankJob);
  for (const name of ["title", "company", "location", "level", "field", "skills", "description", "applyUrl", "expiresAt"] as const) assert.ok(empty[name], name);
  assert.equal(jobFieldsSchema.safeParse({ ...real, source: "himalayas" }).success, false, "no extra fields");
});

test("a search cannot change the database query", () => assert.equal(searchTerm('  c++,id.eq.1)%"_* Node.js '), "c++ id.eq.1 Node.js"));

test("only the practice employer can receive applications from CareerForge, and our own sources stay on", () => {
  assert.deepEqual([tiersFor("fictional"), tiersFor("greenhouse"), tiersFor("careerforge")], [[1, 2], [2, 3], [2, 3]]);
  const ok = (source: string, enabled: boolean, tier: number) => sourceSchema.safeParse({ source, enabled, tier }).success;
  assert.deepEqual([ok("greenhouse", true, 1), ok("greenhouse", false, 3), ok("fictional", false, 1), ok("careerforge", false, 2), ok("fictional", true, 2)], [false, true, false, false, true]);
});

test("every action the database can write has words and an area", () => {
  const sql = ["202612310001_admin_pages.sql", "202612310002_admin_taxonomy.sql"].map(name => readFileSync(`supabase/migrations/${name}`, "utf8")).join("\n");
  const written = new Set([...sql.matchAll(/'((?:job|source|proof|interview|check|workshop|career|skill|course)\.[a-z_]+)'/g)].map(match => match[1]));
  assert.ok(written.size > 18, String(written.size));
  for (const action of written) assert.ok(actions[action], action);
  for (const action of Object.keys(actions)) assert.ok(action.split(".")[0] in areas && areaIcons[action.split(".")[0] as keyof typeof areas], action);
});

test("a log line says what changed in words", () => {
  const line = logText({ id: 1, at: "2026-12-31T10:00:00Z", actor: "Rana", action: "source.changed", target: "fictional", targetId: null, detail: { changes: { enabled: { from: true, to: false }, tier: { from: 1, to: 2 } } } });
  assert.equal(line.target, "Practice jobs");
  assert.ok(line.details.some(text => /on → off/.test(text)) && line.details.some(text => /CareerForge sends it → CareerForge prepares it/.test(text)), line.details.join("; "));
});

test("statistics: no division by zero, short lists, most used first", () => {
  assert.deepEqual([share(1, 0), share(1, 3)], [0, 33]);
  const data = { fields: [{ field: "other", count: 50 }, ...Array.from({ length: 10 }, (_, index) => ({ field: `f${index}`, count: 20 - index }))], cvs: 1, roadmaps: 5, studentsApplied: 0, checksPassed: 0, proven: 0, plans: 0, published: 0 } as unknown as Statistics;
  const fields = topFields(data);
  assert.equal(fields.length, 9); assert.deepEqual(fields[8], ["Everything else", 73]);
  assert.equal(usage(data)[0][0], "Started a roadmap");
});

test("admin endpoints refuse everyone else, other sites, bad input and too many changes", async () => {
  const calls: string[] = [], admin = adminHandlers(async () => access(calls), free), nobody = adminHandlers(async () => null, free);
  for (const work of [nobody.createJob(request("POST", real)), nobody.hideJob(request("PATCH", { hidden: true }), "a"), nobody.deleteJob(request("DELETE"), "a"), nobody.readSources(request("GET")), nobody.saveSource(request("PUT", {})), nobody.readStatistics(request("GET")), nobody.readLog(request("GET"))]) assert.equal((await work).status, 403);
  assert.equal((await admin.createJob(request("POST", real, "https://evil.example"))).status, 403);
  assert.equal((await admin.createJob(request("POST", { ...real, title: "" }))).status, 400);
  assert.equal((await admin.hideJob(request("PATCH", { hidden: "yes" }), "a")).status, 400);
  assert.equal((await admin.updateJob(request("PUT", real), "a/../b")).status, 404);
  assert.equal((await adminHandlers(async () => access(calls), (() => true) as never).deleteJob(request("DELETE"), "a")).status, 429);
  assert.deepEqual(calls, []);
  assert.equal((await admin.createJob(request("POST", real))).status, 201);
  assert.equal((await admin.updateJob(request("PUT", real), "a")).status, 200);
  assert.equal((await admin.saveSource(request("PUT", { source: "greenhouse", enabled: false, tier: 2 }))).status, 200);
  assert.deepEqual(calls, ["save null Junior accountant", "save a Junior accountant", "source greenhouse false 2"]);
  const used = adminHandlers(async () => access([], { async deleteJob() { throw new AdminError("IN_USE", "Hide it instead", 409); } }), free);
  assert.equal((await used.deleteJob(request("DELETE"), "a")).status, 409);
  const down = await adminHandlers(async () => access([], { async statistics() { throw new Error("secret detail"); } }), free).readStatistics(request("GET"));
  assert.equal(down.status, 503); assert.ok(!(await down.text()).includes("secret"));
});
