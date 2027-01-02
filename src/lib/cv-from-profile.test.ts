import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyProfile } from "@/lib/account/schemas";
import { builderStateSchema } from "@/lib/portfolio-site";
import { builderStateFrom, cvPeriod, profileCv } from "./cv-from-profile";
import { fromCv, newDetails } from "./profile-from-cv";

const dates = { startDate: "2022-09-01", endDate: null, isCurrent: true };
const full = {
  profile: { ...emptyProfile, name: "Rana Haddad", headline: "Backend developer", location: "Beirut", bio: "I like building APIs.", project: "Library app: Lends books with Python.", skills: ["Python", "SQL", "Git"] }, email: "rana@example.com",
  education: [{ degree: "BS Computer Science", institution: "Lebanese University", ...dates }],
  experience: [{ role: "Intern", company: "Cedar Studio", description: "Built endpoints. Wrote tests.", startDate: "2025-06-01", endDate: "2025-08-01", isCurrent: false }], languages: ["Arabic (Native)"]
};

test("a filled profile becomes a whole CV, and nothing comes back as new", () => {
  const made = profileCv(full);
  assert.equal(made.ready, true);
  assert.deepEqual(made.missing, []);
  assert.deepEqual(made.has, ["1 degree", "1 job", "1 project", "3 skills", "1 language"]);
  assert.deepEqual([made.cv.name, made.cv.role, made.cv.email, made.cv.education[0].period, made.cv.experience[0].bullets, made.cv.projects[0].name], ["Rana Haddad", "Backend developer", "rana@example.com", "Sep 2022 – Present", ["Built endpoints.", "Wrote tests."], "Library app"]);
  // Straight after making it, "Add your CV to My profile?" has nothing to ask.
  assert.deepEqual(newDetails(fromCv(made.cv, full), full.profile), []);
  for (const fact of ["Rana Haddad", "Cedar Studio", "Lebanese University", "Library app", "Python, SQL, Git", "Arabic"]) assert.ok(made.notes.includes(fact), fact);
});

test("a date that was not given is left out, never written as missing", () => {
  assert.deepEqual([cvPeriod(dates), cvPeriod({ startDate: "2022-09-01", endDate: null, isCurrent: false }), cvPeriod({ startDate: null, endDate: "2023-06-01", isCurrent: false }), cvPeriod({ startDate: null, endDate: null, isCurrent: true }), cvPeriod({ startDate: null, endDate: null, isCurrent: false })], ["Sep 2022 – Present", "Sep 2022", "Jun 2023", "Present", ""]);
});

test("an almost empty profile is not enough, and says what to add", () => {
  const made = profileCv({ ...full, profile: { ...emptyProfile, name: "Rana" }, education: [], experience: [], languages: [] });
  assert.equal(made.ready, false);
  assert.deepEqual(made.missing.map(item => item.what), ["the role you want", "a few lines about you", "your education", "a project or a job", "three skills"]);
  assert.equal(profileCv({ ...full, profile: { ...full.profile, name: "" } }).ready, false);
  // The one-line summary counts when there is no dated record.
  assert.equal(profileCv({ ...full, education: [], profile: { ...emptyProfile, name: "Rana", education: "BS Computer Science, 2026" } }).cv.education[0].degree, "BS Computer Science, 2026");
});

test("making it again keeps the style and photo, and takes nothing from the example person", () => {
  const before = builderStateSchema.parse({ notes: "old", data: { name: "Rana", email: "rana@example.com", summary: "Old words." }, theme: "rose", cvStyle: "ats", photo: "data:image/png;base64,AAAA" });
  const next = builderStateFrom(profileCv(full), before);
  assert.deepEqual([next.theme, next.cvStyle, next.photo, next.data.summary], ["rose", "ats", before.photo, "I like building APIs."]);
  assert.notEqual(next.notes, "old");
  const example = { ...before, data: { ...before.data, email: "sara.khoury@email.com" } };
  assert.equal(builderStateFrom(profileCv(full), example).photo, null);
  assert.equal(JSON.stringify(builderStateFrom(profileCv(full), example)).includes("sara"), false);
});
