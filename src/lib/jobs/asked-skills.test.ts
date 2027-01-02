import assert from "node:assert/strict";
import { test } from "node:test";
import { askedSkills } from "./asked-skills";

test("company words and spoken languages are no missing skills beside technical ones", () => {
  assert.deepEqual(askedSkills(["Python", "Recruitment", "English", "Docker"]), ["Python", "Docker"]);
  assert.deepEqual(askedSkills(["Accounting", "French"]), ["Accounting"], "an accountant's job keeps its own skill");
  assert.deepEqual(askedSkills(["Sales", "Logistics"], "IT Administrator"), [], "a computing job that names no technical skill names none");
  assert.deepEqual(askedSkills(["English"]), []);
});
