import assert from "node:assert/strict";
import { test } from "node:test";
import { builderStateSchema } from "./portfolio-site";
import { cvChanges, describeVersions, versionWriteSchema, type CvContent } from "./cv-versions";
import { exportDocument } from "./account/export-document";
import { cvVersionHandlers, type CvVersionAccess } from "./cv-versions-handlers";

const cv = (data: object = {}, rest: object = {}, photoHash: string | null = null): CvContent => {
  const { photo: _photo, ...state } = builderStateSchema.parse({ data: { name: "Rana Haddad", skills: ["React", "SQL"], experience: [{ title: "Intern", company: "Acme", bullets: ["Built a page"] }], ...data }, ...rest });
  void _photo;
  return { state, photoHash };
};
const id = "f6d04d98-8104-4ea6-8cfa-c488c9af2197", other = "0b3c1c1e-94ab-4f0e-a6a8-5ad0a2ad1c11";

test("the same CV has no changes", () => assert.deepEqual(cvChanges(cv(), cv()), []));

test("jobs, skills and texts are named in plain words", () => {
  assert.deepEqual(cvChanges(cv(), cv({ role: "Developer", summary: "New", skills: ["React", "Git", "Docker"], experience: [{ title: "Developer", company: "Beta", bullets: [] }, { title: "Intern", company: "Acme", bullets: ["Built three pages"] }] })), [
    "Changed the title to “Developer”", "Edited the summary", "Added work: Developer at Beta", "Edited work: Intern at Acme", "Added skills: Git, Docker", "Removed skills: SQL"
  ]);
});

test("a new job title is an edit, a different job is not", () => {
  assert.deepEqual(cvChanges(cv(), cv({ experience: [{ title: "Junior developer", company: "Acme", bullets: ["Built a page"] }] })), ["Edited work: Junior developer at Acme"]);
  assert.deepEqual(cvChanges(cv(), cv({ experience: [{ title: "Waiter", company: "Cafe", bullets: [] }] })), ["Added work: Waiter at Cafe", "Removed work: Intern at Acme"]);
});

test("photo, style, order and notes are noticed", () => {
  assert.deepEqual(cvChanges(cv(), cv({}, { cvStyle: "modern", theme: "rose", notes: "x" }, "a".repeat(64))), ["Added a photo", "Changed the CV style to Modern", "Changed the portfolio colours", "Edited your private notes"]);
  assert.deepEqual(cvChanges(cv({}, {}, "a"), cv({}, {}, "b")), ["Changed the photo"]);
  assert.deepEqual(cvChanges(cv(), cv({ skills: ["SQL", "React"] })), ["Reordered skills"]);
  const a = { title: "A", company: "X" }, b = { title: "B", company: "Y" };
  assert.deepEqual(cvChanges(cv({ experience: [a, b] }), cv({ experience: [b, a] })), ["Changed the order or layout"]);
});

test("long lists stay short", () => assert.deepEqual(cvChanges(cv({ skills: [] }), cv({ skills: ["A", "B", "C", "D", "E", "F"] })), ["Added skills: A, B, C and 3 more"]));

test("each version says what it changed and what came after", () => {
  const version = (content: CvContent, versionId: string) => ({ ...content, id: versionId, name: null, applications: [], editedAt: "2026-12-30T10:00:00Z" });
  const list = describeVersions({ current: { ...cv({ skills: ["React", "SQL", "Git"] }), editedAt: "2026-12-30T11:00:00Z", revision: id }, versions: [version(cv(), id), version(cv({ skills: ["React"] }), other)] });
  assert.deepEqual(list.current?.changes, ["Added skills: Git"]);
  assert.deepEqual(list.versions.map(item => [item.changes, item.since]), [[["Added skills: SQL"], ["Added skills: Git"]], [[], ["Added skills: SQL, Git"]]]);
});

const empty = { current: null, versions: [] };
const access = (over: Partial<CvVersionAccess> = {}): CvVersionAccess => ({ userId: "u", list: async () => empty, open: async () => null, name: async () => true, restore: async () => "restored", remove: async () => true, ...over });
const post = (body: unknown, origin = "http://localhost:3000") => new Request("http://localhost:3000/api/v1/cv-versions", { method: "POST", headers: { Origin: origin }, body: JSON.stringify(body) });

test("the API refuses visitors, other sites and bad input", async () => {
  const signedOut = cvVersionHandlers(async () => null, () => 0), open = cvVersionHandlers(async () => access(), () => 0);
  assert.equal((await signedOut.GET()).status, 401);
  assert.equal((await signedOut.POST(post({ action: "delete", id }))).status, 401);
  assert.equal((await open.POST(post({ action: "delete", id }, "https://evil.example"))).status, 403);
  for (const body of [{ action: "keep", name: "  " }, { action: "keep", name: "a".repeat(81) }, { action: "delete", id: "1" }, { action: "restore", id }, { action: "wipe" }]) assert.equal((await open.POST(post(body))).status, 400, JSON.stringify(body));
  assert.equal(versionWriteSchema.safeParse({ action: "rename", id, name: "" }).success, true, "an empty name removes it");
  assert.equal((await cvVersionHandlers(async () => access(), () => 5).POST(post({ action: "delete", id }))).status, 429);
});

test("the API answers each outcome honestly", async () => {
  const call = async (over: Partial<CvVersionAccess>, body: unknown) => (await cvVersionHandlers(async () => access(over), () => 0).POST(post(body))).status;
  const restore = { action: "restore", id, revision: other };
  assert.equal(await call({}, restore), 200);
  assert.equal(await call({ restore: async () => "conflict" }, restore), 409);
  assert.equal(await call({ restore: async () => "missing" }, restore), 404);
  assert.equal(await call({ name: async () => false }, { action: "keep", name: "A" }), 404);
  assert.equal(await call({ remove: async () => false }, { action: "delete", id }), 404);
  assert.equal(await call({ remove: async () => { throw new Error("down"); } }, { action: "delete", id }), 503);
});

test("the downloaded data shows a photo as a picture, and nothing else as one", () => {
  const page = exportDocument({ cv_photos: [{ number: 1, photo: "data:image/png;base64,iVBORw0KGgo=" }, { number: 2, photo: 'data:image/png;base64,A" onerror="alert(1)' }, { number: 3, photo: "data:image/svg+xml;base64,PHN2Zz4=" }] }, [], new Date("2026-12-30T10:00:00Z"));
  assert.equal(page.match(/<img /g)?.length, 1);
  assert.ok(!page.includes('onerror="'));
});
