import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyProfile, type AccountProfile } from "@/lib/account/schemas";
import { builderDataSchema } from "@/lib/portfolio-site";
import { EXAMPLE, fromCv, newDetails, readPeriod } from "./profile-from-cv";
import { readFileSync } from "node:fs";

const cv = (over: object = {}) => builderDataSchema.parse({ name: "Rana Haddad", role: "Backend developer", summary: "I build payment APIs.", email: "rana@example.com", location: "Beirut, Lebanon",
  experience: [{ company: "Murex", title: "Backend Intern", period: "Jun 2025 – Aug 2025", bullets: ["Built a payment API.", "Wrote tests."] }],
  education: [{ school: "Lebanese University", degree: "BS Computer Science", period: "2022 – 2026" }], skills: ["Java", "java", "New skill", "SQL"], languages: ["Arabic"],
  projects: [{ name: "Budget app", description: "Tracks spending." }], ...over });
const known = (over: Partial<AccountProfile> = {}, education: { institution: string; degree: string }[] = [], experience: { company: string; role: string }[] = []) => ({ profile: { ...emptyProfile, ...over }, education, experience });

test("a finished CV becomes profile details, records and skills, without placeholders", () => {
  const found = fromCv(cv(), known())!;
  assert.deepEqual(found.profile, { name: "Rana Haddad", headline: "Backend developer", location: "Beirut, Lebanon", bio: "I build payment APIs.", education: "BS Computer Science, Lebanese University", project: "Budget app: Tracks spending.", skills: ["java", "SQL"] });
  assert.deepEqual(found.experience, [{ company: "Murex", role: "Backend Intern", description: "Built a payment API.\nWrote tests.", startDate: "2025-06-01", endDate: "2025-08-01", isCurrent: false, years: "Jun 2025 – Aug 2025" }]);
  assert.equal(found.education[0].startDate, null);
  assert.equal(found.education[0].years, "2022 – 2026");
  assert.equal(JSON.stringify(found).includes("rana@example.com"), false);
});

test("the example person never reaches a profile, not even in parts", () => {
  assert.equal(fromCv(cv({ email: " Sara.Khoury@email.com " }), known()), null);
  const left = fromCv(cv({ name: "Rana Haddad", role: EXAMPLE.role, summary: `${EXAMPLE.summary} More.`, location: EXAMPLE.location, skills: [...EXAMPLE.skills], education: [],
    experience: [{ company: "Google", title: "Front-End Engineer", period: "2 years", bullets: ["x"] }], projects: [{ name: "Weather App", description: "y" }] }), known())!;
  assert.deepEqual(left.profile, { name: "Rana Haddad", headline: "", location: "", bio: "", education: "", project: "", skills: [] });
  assert.deepEqual(left.experience, []);
  // The builder is a separate file: when its example changes, this one has to follow.
  const builder = readFileSync("src/components/PortfolioBuilder.jsx", "utf8");
  for (const word of [EXAMPLE.email, EXAMPLE.role, EXAMPLE.summary, EXAMPLE.location, ...EXAMPLE.projects, ...EXAMPLE.jobs.flatMap(job => job.split("|")), EXAMPLE.skills.map(skill => `"${skill}"`).join(", ")]) assert.ok(builder.includes(word), word);
});

test("what the profile already has is not offered a second time", () => {
  const have = known({ name: "Rana", headline: "Student", location: "Beirut", bio: "Hi", education: "BS", project: "App", skills: ["JAVA", "sql"] }, [{ institution: "The Lebanese University", degree: "BS Computer Science" }], [{ company: "MUREX", role: "Backend intern" }]);
  const found = fromCv(cv(), have)!;
  assert.deepEqual([found.education, found.experience, newDetails(found, have.profile)], [[], [], []]);
  // A second job at the same company is a new one.
  assert.equal(fromCv(cv(), known({}, [], [{ company: "Murex", role: "QA Intern" }]))!.experience.length, 1);
  assert.equal(newDetails(fromCv(cv(), known())!, emptyProfile).length, 10);
  assert.deepEqual(newDetails(null, emptyProfile), []);
});

test("periods become dates only when the month is given", () => {
  const dates = (text: string) => { const { startDate, endDate, isCurrent } = readPeriod(text); return [startDate, endDate, isCurrent]; };
  assert.deepEqual(dates("Sep 2022 - Present"), ["2022-09-01", null, true]);
  assert.deepEqual(dates("09/2022 – 06/2026"), ["2022-09-01", "2026-06-01", false]);
  assert.deepEqual(dates("September 2022 to June 2026"), ["2022-09-01", "2026-06-01", false]);
  assert.deepEqual(dates("sept. 2022 – juin 2026"), ["2022-09-01", "2026-06-01", false]);
  assert.deepEqual(dates("2022 – 2026"), [null, null, false]);
  assert.deepEqual(dates("2022 – Present"), [null, null, true]);
  assert.deepEqual(dates("2022 – Jun 2026"), [null, "2026-06-01", false]);
  assert.deepEqual(dates("Jun 2026"), [null, null, false]);
  assert.deepEqual(dates("Jun 2026 – Jan 2024"), [null, null, false]);
  assert.deepEqual(dates("2 years"), [null, null, false]);
  assert.deepEqual(dates(""), [null, null, false]);
  assert.deepEqual(dates("13/2022 – 06/2026"), [null, "2026-06-01", false]);
});

test("long text is kept to the profile's limits and ends with a whole sentence", () => {
  const found = fromCv(cv({ summary: "I build useful things for people. ".repeat(60) }), known())!;
  assert.ok(found.profile.bio.length <= 1000 && found.profile.bio.endsWith("."));
});
