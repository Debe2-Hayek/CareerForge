import assert from "node:assert/strict";
import { test } from "node:test";
import { retryOnce } from "./retry";

test("a read that fails once is tried again, and only once", async () => {
  const run = (failures: number) => { let calls = 0; return { count: () => calls, read: async () => { if (++calls <= failures) throw new Error(`failure ${calls}`); return "jobs"; } }; };
  const fine = run(0), hiccup = run(1), broken = run(9);
  assert.equal(await retryOnce(fine.read, 0), "jobs");
  assert.equal(await retryOnce(hiccup.read, 0), "jobs");
  await assert.rejects(retryOnce(broken.read, 0), /failure 2/);
  assert.deepEqual([fine, hiccup, broken].map(item => item.count()), [1, 2, 2]);
});
