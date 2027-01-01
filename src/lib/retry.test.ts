import assert from "node:assert/strict";
import { test } from "node:test";
import { orInstead, retryOnce } from "./retry";

test("a read that fails once is tried again, and only once", async () => {
  const run = (failures: number) => { let calls = 0; return { count: () => calls, read: async () => { if (++calls <= failures) throw new Error(`failure ${calls}`); return "jobs"; } }; };
  const fine = run(0), hiccup = run(1), broken = run(9);
  assert.equal(await retryOnce(fine.read, 0), "jobs");
  assert.equal(await retryOnce(hiccup.read, 0), "jobs");
  await assert.rejects(retryOnce(broken.read, 0), /failure 2/);
  assert.deepEqual([fine, hiccup, broken].map(item => item.count()), [1, 2, 2]);
});

test("something else is shown when an answer is late or fails, and the late work is told to stop", async () => {
  let stopped = false;
  const slow = (signal: AbortSignal) => new Promise<string>((_, reject) => signal.addEventListener("abort", () => { stopped = true; reject(new Error("stopped")); }));
  assert.equal(await orInstead(async () => "matches", 50, async () => "newest"), "matches");
  assert.equal(stopped, false);
  assert.equal(await orInstead(slow, 10, async () => "newest"), "newest");
  assert.equal(stopped, true);
  assert.equal(await orInstead(async () => { throw new Error("broken"); }, 50, async () => "newest"), "newest");
  await assert.rejects(orInstead(slow, 10, async () => { throw new Error("both failed"); }), /both failed/);
});
