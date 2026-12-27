import assert from "node:assert/strict";
import test from "node:test";
import { academicHandlers, AcademicError, type AcademicAccess } from "./handlers";

const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const fields = { code: "CS310", name: "Databases", credits: 3, status: "passed", grade: "85", term: "Fall 2025", kind: "required", teaches: ["SQL"], requires: [] };
const plan = { program: "BS CS", institution: "", requiredCredits: 100, scale: "100", passMark: 60, repeatRule: "last", targetCareer: null };
let calls: string[] = [];
const access = (userId: string, over: Partial<AcademicAccess> = {}): AcademicAccess => ({
  userId, courses: async () => [], add: async courses => { calls.push(`add ${courses.length}`); return []; }, update: async (_, revision, course) => { calls.push("update"); return { ...course, id, revision }; }, remove: async () => { calls.push("remove"); },
  plan: async () => null, savePlan: async (saved, revision) => { calls.push("plan"); return { ...saved, revision: revision ?? id }; }, overview: async () => null, ...over
});
const request = (method: string, body?: unknown, origin = "http://localhost") => new Request("http://localhost/api/v1/courses", { method, headers: { "Content-Type": "application/json", Origin: origin }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
const code = async (response: Response) => (await response.json()).error.code as string;

test("guests and other sites are refused before anything is read or written", async () => {
  calls = [];
  const guest = academicHandlers(async () => null), owner = academicHandlers(async () => access("p1"));
  for (const response of [await guest.list(request("GET")), await guest.overview(request("GET")), await guest.add(request("POST", { courses: [fields] })), await guest.remove(request("DELETE", { revision: id }), id)]) assert.equal(response.status, 401);
  for (const response of [await owner.add(request("POST", { courses: [fields] }, "https://evil.example")), await owner.savePlan(request("PUT", { plan, revision: null }, "https://evil.example"))]) assert.equal(response.status, 403);
  assert.deepEqual(calls, []);
});

test("valid changes reach the store; wrong ones are explained and do not", async () => {
  calls = [];
  const handler = academicHandlers(async () => access("p2"));
  assert.equal((await handler.add(request("POST", { courses: [fields, { ...fields, term: "Spring 2026" }] }))).status, 201);
  assert.equal((await handler.update(request("PATCH", { revision: id, course: fields }), id)).status, 200);
  assert.equal((await handler.remove(request("DELETE", { revision: id }), id)).status, 204);
  assert.equal((await handler.savePlan(request("PUT", { plan, revision: null }))).status, 200);
  assert.deepEqual(calls, ["add 2", "update", "remove", "plan"]);
  for (const response of [await handler.add(request("POST", { courses: [] })), await handler.add(request("POST", { courses: Array(101).fill(fields) })), await handler.add(request("POST", { courses: [{ ...fields, user_id: id }] })), await handler.savePlan(request("PUT", { plan: { ...plan, requiredCredits: 0 }, revision: null }))]) assert.equal(response.status, 400);
  const planned = await handler.add(request("POST", { courses: [{ ...fields, status: "planned" }] }));
  assert.match((await planned.json()).error.message, /grade needs a finished course/);
  assert.equal((await handler.update(request("PATCH", { revision: id, course: fields }), "1")).status, 404);
  assert.equal(calls.length, 4);
});

test("a change made in another tab is a conflict; storage trouble says nothing private", async () => {
  const stale = academicHandlers(async () => access("p3", { update: async () => { throw new AcademicError("CONFLICT", "This changed in another tab.", 409); }, courses: async () => { throw new Error("secret table name"); } }));
  assert.equal(await code(await stale.update(request("PATCH", { revision: id, course: fields }), id)), "CONFLICT");
  const failed = await stale.list(request("GET"));
  assert.equal(failed.status, 503); assert.doesNotMatch(await failed.text(), /secret/);
});

test("too many writes are slowed down, reading is not", async () => {
  const handler = academicHandlers(async () => access("p4")), seen = new Set<number>();
  for (let i = 0; i < 70; i++) seen.add((await handler.savePlan(request("PUT", { plan, revision: null }))).status);
  assert.deepEqual([...seen], [200, 429]);
  assert.equal((await handler.list(request("GET"))).status, 200);
});
