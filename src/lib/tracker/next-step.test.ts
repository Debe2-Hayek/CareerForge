import assert from "node:assert/strict";
import test from "node:test";
import { nextStep, pathStep, summary } from "./next-step";

const now = Date.parse("2026-12-27T12:00:00Z");
const ago = (days: number) => new Date(now - days * 86_400_000).toISOString();

test("an application is followed up after two weeks of silence, not before", () => {
  const early = nextStep({ status: "Applied", since: ago(13), open: true }, now);
  assert.deepEqual([early.now, early.action], [false, null]);
  assert.match(early.text, /Follow up tomorrow/);
  assert.match(nextStep({ status: "Applied", since: ago(0), open: true }, now).text, /Sent today\. Follow up in 14 days/);
  const late = nextStep({ status: "Applied", since: ago(14), open: false }, now);
  assert.deepEqual([late.now, late.action], [true, "follow-up"]);
});

test("a saved job is urgent only when it closes soon and is still open", () => {
  assert.deepEqual(nextStep({ status: "Saved", since: ago(1), expiresAt: ago(-7), open: true }, now), { text: "Closes in 7 days. Apply first.", now: true, action: "write", label: "Write my application", group: "now", order: 2 });
  assert.equal(nextStep({ status: "Saved", since: ago(1), expiresAt: ago(-8), open: true }, now).now, false);
  assert.match(nextStep({ status: "Saved", since: ago(1), expiresAt: ago(-0.2), open: true }, now).text, /in 1 day\./);
  const closed = nextStep({ status: "Saved", since: ago(3), expiresAt: ago(1), open: false }, now);
  assert.deepEqual([closed.now, closed.action], [false, null]);
});

test("unknown dates are left out instead of guessed", () => {
  assert.equal(nextStep({ status: "Applied", since: null, open: true }, now).text, "Sent. Waiting for an answer.");
  assert.equal(nextStep({ status: "Saved", since: "not a date", open: true }, now).text, "Saved. Not sent yet.");
  assert.equal(nextStep({ status: "Offer", open: true }, now).text, "You got an offer. Check the date you must answer by.");
  assert.equal(nextStep({ status: "Interview", since: ago(-1), open: true }, now).text, "You got an interview today. Reread the job and prepare your examples.");
});

test("what is written for a saved job decides its one button", () => {
  const saved = (run: Parameters<typeof nextStep>[0]["run"], over = {}) => { const step = nextStep({ status: "Saved", since: ago(1), open: true, run, ...over }, now); return [step.group, step.action, step.label]; };
  assert.deepEqual(saved(null), ["apply", "write", "Write my application"]);
  assert.deepEqual(saved("declined"), ["apply", "write", "Write my application"], "a declined text leaves the job as it was");
  assert.deepEqual(saved("review"), ["now", "review", "Read and approve"]);
  assert.deepEqual(saved("approved"), ["now", "send", "Send it"]);
  assert.deepEqual([saved("running")[1], saved("stopped")[1]], ["continue", "decide"]);
  assert.deepEqual(saved("approved", { open: false }), ["finished", null, null], "a closed job asks for nothing");
  assert.equal(nextStep({ status: "Saved", since: ago(1), expiresAt: ago(-2), open: true, run: "review" }, now).text, "Closes in 2 days. Your CV and letter are written. Read them first.");
  assert.equal(nextStep({ status: "Applied", since: ago(2), open: true, run: "review" }, now).group, "waiting", "after applying the draft no longer matters");
});

test("the path and the sentence above the list follow the jobs", () => {
  assert.deepEqual([pathStep(null), pathStep("Saved", "review"), pathStep("Saved", "approved"), pathStep("Applied", null), pathStep("Rejected")], [0, 0, 1, 2, 3]);
  const step = (group: "now" | "apply" | "waiting" | "finished") => ({ group });
  assert.equal(summary([step("now"), step("waiting"), step("waiting"), step("apply")]), "1 job needs you now. 2 are waiting for an answer.");
  assert.equal(summary([step("apply")]), "1 is saved and not sent yet.");
  assert.equal(summary([step("finished")]), "Nothing needs you right now.");
});
