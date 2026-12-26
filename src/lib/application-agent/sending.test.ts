import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { eventText, practiceForm, readAnswers, rulesSchema, type Answer, type Submission } from "./sending";
import { sendingHandlers, type SendAccess } from "./sending-handlers";

const profile = { name: "Rana Haddad", email: "rana@example.invalid", location: "Beirut", education: "BS Computer Science, LU", languages: "Arabic (Native)", years: 0.25 };
const onSite = { location: "Beirut, Lebanon", mode: "On-site", type: "Full-time" }, remote = { location: "Remote", mode: "Remote", type: "Internship" };
const good = { name: "Rana Haddad", email: "rana@example.invalid", location: "Beirut", permit: "Yes", start: "2027-02-01", hours: "20" };

test("form: known facts are filled in; sensitive questions are always empty and marked for the student", () => {
  for (const job of [onSite, remote]) {
    const fields = practiceForm(job, profile);
    for (const field of fields) assert.equal(field.from === "you", field.value === "", field.id);
    for (const id of ["permit", "start", "phone"]) assert.equal(fields.find(field => field.id === id)?.from, "you");
  }
  const ids = (job: typeof onSite) => practiceForm(job, profile).map(field => field.id);
  assert.ok(ids(onSite).includes("onsite") && ids(onSite).includes("salary") && !ids(onSite).includes("hours"));
  assert.ok(!ids(remote).includes("onsite") && ids(remote).includes("hours"));
  const value = (years: number) => practiceForm(remote, { ...profile, years }).find(field => field.id === "experience")?.value;
  assert.deepEqual([value(0), value(0.4), value(1.9), value(3)], ["", "Less than 1 year", "1 year", "3 years"], "no experience is left empty, not invented");
});

test("answers: required, known, valid and in the form's own options", () => {
  const fields = practiceForm(remote, profile);
  const read = readAnswers(fields, good);
  assert.ok("answers" in read && read.answers.some(answer => answer.label === "Hours you can work each week" && answer.value === "20"));
  for (const [change, field] of [[{ permit: "" }, "permit"], [{ permit: "Maybe" }, "permit"], [{ email: "x" }, "email"], [{ start: "soon" }, "start"], [{ start: "2027-02-31" }, "start"], [{ hours: "200" }, "hours"], [{ phone: "call me" }, "phone"], [{ salary: "1" }, "salary"]] as const) {
    const result = readAnswers(fields, { ...good, ...change });
    assert.ok("field" in result && result.field === field, field);
  }
});

test("rules: bounds, and history is readable for every kind", () => {
  const rules = { consent: true, dailyLimit: 5, minMatch: 35, excluded: ["Acme"] };
  assert.ok(rulesSchema.safeParse(rules).success);
  for (const bad of [{ dailyLimit: 0 }, { dailyLimit: 21 }, { minMatch: 101 }, { excluded: [""] }, { excluded: Array(51).fill("a") }, { extra: 1 }]) assert.equal(rulesSchema.safeParse({ ...rules, ...bad }).success, false);
  for (const kind of ["consent_given", "consent_withdrawn", "rules_changed", "send_started", "send_failed", "sent", "withdrawn", "status"]) assert.notEqual(eventText({ kind, detail: {} }), "Something changed.");
  assert.equal(eventText({ kind: "status", detail: { from: "Saved", to: "Applied", title: "Dev", company: "Acme" } }), "Tracker: Dev, Acme moved from Saved to Applied.");
});

const ORIGIN = "http://localhost:3000";
const req = (method: string, body: unknown, origin = ORIGIN) => new Request(`${ORIGIN}/api/v1/application-agent/send`, { method, headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify(body) });
/** An employer inbox in memory, with the same promise as the database: one application per submission. */
function employer(over: Partial<SendAccess> = {}) {
  const inbox = new Set<string>(), calls: string[] = [];
  let state: { status: Submission["status"]; answers: Answer[] } | null = null;
  const access: SendAccess = {
    userId: randomUUID(), form: async id => id === "2" ? practiceForm(remote, profile) : null,
    begin: async (_id, answers) => { calls.push("begin"); if (state?.status === "sent") return { status: "sent" }; state = { status: "sending", answers }; return { status: "ready", id: "s1" }; },
    deliver: async id => { calls.push("deliver"); inbox.add(id); }, finish: async id => { calls.push("finish"); state = { ...state!, status: inbox.has(id) ? "sent" : "failed" }; },
    submission: async () => state && { jobId: "2", status: state.status, reference: state.status === "sent" ? "PR-1" : null, error: null, attempts: 1, startedAt: "", sentAt: null, payload: { job: { id: "2", title: "T", company: "C" }, cv: { headline: "", summary: "", highlights: [], skills: [] }, letter: "", answers: state.answers } },
    withdraw: async () => { if (state?.status !== "sent") return false; state = { ...state, status: "withdrawn" }; return true; }, saveRules: async () => { calls.push("rules"); }, ...over
  };
  return { access, inbox, calls };
}
const statusOf = async (response: Response) => (await response.json() as { submission: Submission }).submission.status;

test("send: session, origin and input are checked before anything is reserved", async () => {
  const box = employer(), { POST, PUT, DELETE } = sendingHandlers(async () => box.access);
  assert.equal((await sendingHandlers(async () => null).POST(req("POST", { jobId: "2", answers: good }))).status, 401);
  assert.equal((await POST(req("POST", { jobId: "2", answers: good }, "https://evil.example"))).status, 403);
  assert.equal((await POST(req("POST", { jobId: "2" }))).status, 400);
  assert.equal((await POST(req("POST", { jobId: "9", answers: good }))).status, 404);
  const missing = await POST(req("POST", { jobId: "2", answers: { ...good, permit: "" } }));
  assert.deepEqual([missing.status, (await missing.json()).error.message], [400, "Answer this first: Are you allowed to work where you live?"]);
  assert.equal((await DELETE(req("DELETE", { jobId: "2" }))).status, 404);
  assert.equal((await PUT(req("PUT", { consent: true, dailyLimit: 99, minMatch: 1, excluded: [] }))).status, 400);
  assert.deepEqual(box.calls, []);
});

test("send: one delivery, repeats change nothing, withdrawal works", async () => {
  const box = employer(), { POST, DELETE } = sendingHandlers(async () => box.access);
  assert.equal(await statusOf(await POST(req("POST", { jobId: "2", answers: good }))), "sent");
  assert.equal(await statusOf(await POST(req("POST", { jobId: "2", answers: good }))), "sent");
  assert.deepEqual(box.calls, ["begin", "deliver", "finish", "begin"]);
  assert.equal(await statusOf(await DELETE(req("DELETE", { jobId: "2" }))), "withdrawn");
});

test("send: a failed delivery is recorded once and never retried by itself; a lost reply still counts as sent", async () => {
  const down = employer({ deliver: async () => { throw new Error("down"); } });
  assert.equal(await statusOf(await sendingHandlers(async () => down.access).POST(req("POST", { jobId: "2", answers: good }))), "failed");
  assert.deepEqual(down.calls, ["begin", "finish"]);
  const lost: ReturnType<typeof employer> = employer({ deliver: async id => { lost.inbox.add(id); throw new Error("reply lost"); } });
  assert.equal(await statusOf(await sendingHandlers(async () => lost.access).POST(req("POST", { jobId: "2", answers: good }))), "sent");
  const unknown = employer({ finish: async () => { throw new Error("database gone"); } });
  const response = await sendingHandlers(async () => unknown.access).POST(req("POST", { jobId: "2", answers: good }));
  assert.deepEqual([response.status, (await response.json()).error.code], [503, "SEND_UNKNOWN"], "never claims a result it does not know");
});

test("send: every refusal from the rules is explained", async () => {
  for (const reason of ["consent", "daily_limit", "excluded", "not_approved", "not_practice", "closed", "applied", "in_progress"] as const) {
    const box = employer({ begin: async () => ({ status: "blocked", reason }) });
    const response = await sendingHandlers(async () => box.access).POST(req("POST", { jobId: "2", answers: good }));
    const { error } = await response.json() as { error: { message: string } };
    assert.ok(response.status === 409 && error.message.length > 20, reason);
    assert.deepEqual(box.calls, []);
  }
});
