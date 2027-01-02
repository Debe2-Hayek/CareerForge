import assert from "node:assert/strict";
import { test } from "node:test";
import { closeSkills, isComputing } from "./skill-fields";

test("a job's field brings the skills the advert forgot to name", () => {
  assert.deepEqual(closeSkills("Junior Frontend Developer", ["React"], ["CSS", "Photoshop", "Java"]), ["CSS"]);
  assert.deepEqual(closeSkills("Cyber Security Specialist", ["CI/CD"], ["Networking", "Wireshark", "Word"]), ["Networking", "Wireshark"]);
  assert.deepEqual(closeSkills("IT-Systemadministrator (m/w/d)", [], ["Linux", "React"]), ["Linux"]);
  assert.deepEqual(closeSkills("Full Stack Developer", ["Kotlin", "Swift", "Flutter", "Git"], ["Android", "Tableau"]), ["Android"]);
  // Without a telling title, two asked skills of a field show what the work is.
  assert.deepEqual(closeSkills("Graduate programme", ["Docker", "Kubernetes"], ["Terraform", "HTML"]), ["Terraform"]);
  assert.deepEqual(closeSkills("Head Chef", [], ["HTML", "Java"]), []);
});
test("computing work is seen in the title", () => {
  assert.ok(isComputing("IT Administrator") && isComputing("Junior Developer"));
  assert.ok(!isComputing("Accountant") && !isComputing("Head Chef"));
});
