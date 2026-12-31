import assert from "node:assert/strict";
import test from "node:test";
import { sharedAnswers } from "./shared-answer";

test("the same public question is worked out once, and an old answer helps when asking fails", async () => {
  let time = 0, calls = 0, broken = false;
  const ask = sharedAnswers<number>({ fresh: 100, usable: 1000, size: 2, now: () => time });
  const work = async () => { calls++; if (broken) throw new Error("timeout"); return calls; };
  assert.deepEqual(await Promise.all([ask("a", work), ask("a", work), ask("a", work)]), [1, 1, 1], "asked together");
  assert.equal(await ask("b", work), 2, "another question has its own answer");
  time = 50; assert.equal(await ask("a", work), 1);
  time = 150; assert.equal(await ask("a", work), 3, "asked again when old");
  broken = true; time = 400; assert.equal(await ask("a", work), 3, "the last answer when asking fails");
  time = 2000; await assert.rejects(ask("a", work), /timeout/, "but not a very old one");
  broken = false; assert.equal(await ask("a", work), 6, "a failure is not remembered");
  for (const key of ["x", "y", "z"]) await ask(key, work);
  const before = calls; await ask("x", work); assert.equal(calls, before + 1, "only the latest questions are kept");
});
