// Live check of the Academic planner on DEVELOPMENT only, with a temporary student who is deleted at the end.
//   PLAYWRIGHT_BASE_URL=http://localhost:3000 EXPECTED_SUPABASE_PROJECT_REF=<dev ref> node --env-file=.env scripts/verify-planner-live.mjs
import { choose } from "./choose.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { liveDb } from "./live-db.mjs";
import { chromium } from "@playwright/test";
import { expect } from "./live-expect.mjs";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
const expectedRef = process.env.EXPECTED_SUPABASE_PROJECT_REF;
const connection = (process.env.DIRECT_URL || process.env.DATABASE_URL || "").trim();
const shots = "test-results/planner-live";
const user = { id: randomUUID(), password: `Test-${randomUUID()}!` };
user.email = `${user.id}@careerforge.invalid`;
const db = liveDb({ connectionString: connection, connectionTimeoutMillis: 15000, statement_timeout: 15000 });
const axe = readFileSync("node_modules/axe-core/axe.min.js", "utf8");
let browser, stage = "setup";
try {
  if (!expectedRef || !connection) throw new Error("Set EXPECTED_SUPABASE_PROJECT_REF and a database URL.");
  const url = new URL(connection);
  if (!url.hostname.includes(expectedRef) && !decodeURIComponent(url.username).endsWith(`.${expectedRef}`)) throw new Error("DATABASE_PROJECT_MISMATCH");
  if (expectedRef === "gmrribyxcpcmqlqhdwea") throw new Error("Never run this against production.");
  await db.connect();
  await db.query(`insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current, phone_change, phone_change_token, reauthentication_token)
    values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, extensions.crypt($3, extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '', '', '', '', '')`, [user.id, user.email, user.password]);
  await db.query(`insert into auth.identities (id, provider_id, user_id, identity_data, provider, created_at, updated_at) values ($1, $2::text, $2::uuid, $3, 'email', now(), now())`,
    [randomUUID(), user.id, JSON.stringify({ sub: user.id, email: user.email, email_verified: true })]);
  await db.query("update public.profiles set full_name = 'Rana Haddad', headline = 'Aspiring backend developer', self_reported_skills = $2 where id = $1", [user.id, ["Python", "Git", "SQL"]]);
  await db.query("insert into public.education_records (request_id, user_id, institution, degree, is_current) values (gen_random_uuid(), $1, 'Test University', 'BS Computer Science', true)", [user.id]);
  browser = await chromium.launch({ channel: process.platform === "win32" ? "msedge" : "chromium", headless: true });
  await mkdir(shots, { recursive: true });
  const context = await browser.newContext({ baseURL, viewport: { width: 1280, height: 900 }, colorScheme: "dark", reducedMotion: "reduce" });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  // The two refusals this check causes on purpose are the only expected messages.
  page.on("console", message => { if (message.type() === "error" && !/status of 409/.test(message.text())) errors.push(message.text().slice(0, 1500)); });
  await page.goto("/login");
  await page.getByLabel("Email address").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/account$/, { timeout: 30000 });

  stage = "a new plan starts from the degree on the profile";
  await page.goto("/academic-planner");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Plan your degree", { timeout: 30000 });
  await expect(page.getByLabel("Degree", { exact: true })).toHaveValue("BS Computer Science");
  await page.screenshot({ caret: "initial", path: `${shots}/start.png` });
  await page.getByLabel(/^Credits needed/).fill("60");
  await page.getByRole("button", { name: "Create my plan" }).click();
  await expect(page.getByRole("heading", { name: "0 of 60 credits." })).toBeVisible({ timeout: 20000 });

  stage = "paste a transcript: read, previewed, unclear lines shown";
  await page.getByRole("button", { name: "Paste a list" }).click();
  await page.getByRole("textbox").fill(["Fall 2024", "CS101\tIntroduction to Programming\t3\t88", "MATH210 Linear Algebra 3 52", "ENG101 English Communication 3 91", "Spring 2025", "CS201 Data Structures 3 79", "MATH210 Linear Algebra 3 74", "Fall 2025", "CS220 Operating Systems 3 81", "Spring 2026", "CS310, Computer Networks, 3, In progress", "Total credits earned", "Fall 2026", "CS320 Database Systems 3", "CS330 Software Engineering 3", "CS410 Machine Learning 3", "ART100 Music Appreciation 3"].join("\n"));
  await expect(page.getByText("11 courses found")).toBeVisible();
  await expect(page.getByText("1 line not read")).toBeVisible();
  await page.screenshot({ caret: "initial", path: `${shots}/paste.png` });
  await page.getByRole("button", { name: "Add 11" }).click();
  await expect(page.getByRole("heading", { name: "15 of 60 credits." })).toBeVisible({ timeout: 20000 });
  const tile = async name => (await page.locator("dl > div", { hasText: name }).innerText()).replace(/\s+/g, " ");
  assert.match(await tile("Average"), /82\.6 \/ 100/, "the repeated course counts with its last grade");
  assert.match(await tile("Not in your plan yet"), /30/);

  stage = "the career decides the order, and only its gaps count";
  const career = page.getByLabel("For this career");
  await choose(career, { label: "Backend Developer" });
  await expect(page.getByText("is your closest career today")).toHaveCount(0, { timeout: 20000 });
  const first = page.locator("ol > li").first();
  await expect(first).toContainText("Database Systems");
  await expect(first).not.toContainText("SQLCritical");
  assert.equal(await page.locator("ol > li", { hasText: "Music Appreciation" }).count(), 0);
  const api = await page.evaluate(() => fetch("/api/v1/courses/plan").then(response => response.json()));
  assert.equal(api.plan.recommended.suggestions[0].course.code, "CS320"); assert.equal(api.plan.progress.earned, 15);

  stage = "edit: a prerequisite, then a grade";
  await page.getByRole("button", { name: /^Database Systems/ }).click();
  await page.getByLabel(/^Needs first/).fill("CS330");
  await page.getByRole("button", { name: "Save course" }).click();
  await expect(page.getByText("First pass CS330.")).toBeVisible({ timeout: 20000 });
  await page.getByRole("button", { name: /^Computer Networks/ }).click();
  await choose(page.getByLabel("Status"), "passed");
  await page.getByLabel(/^Grade/).fill("55");
  await page.screenshot({ caret: "initial", path: `${shots}/edit.png` });
  await page.getByRole("button", { name: "Save course" }).click();
  await expect(page.getByText(/Still to pass: CS310/)).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole("heading", { name: "15 of 60 credits." })).toBeVisible();

  stage = "pictures, contrast and width";
  for (const theme of ["dark", "light"]) for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(value => { document.documentElement.dataset.theme = value; }, theme);
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "no sideways scrolling");
    await page.screenshot({ caret: "initial", path: `${shots}/${theme}-${width}.png`, fullPage: true });
    await page.evaluate(axe);
    const check = () => page.evaluate(() => window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] }).then(result => result.violations.map(item => `${item.id} ${item.nodes[0].target}`)));
    assert.deepEqual(await check(), []);
    await page.getByRole("button", { name: "Add a course" }).click();
    assert.deepEqual(await check(), []);
    await page.screenshot({ caret: "initial", path: `${shots}/form-${theme}-${width}.png` });
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  await page.setViewportSize({ width: 1280, height: 900 });

  stage = "the same course in one term is refused, and removing works";
  await page.getByRole("button", { name: "Add a course" }).click();
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("Operating Systems");
  await expect(page.getByLabel(/^What it teaches/)).toHaveValue(/Linux/);
  await page.getByRole("textbox", { name: "Code", exact: true }).fill("cs 220"); await choose(page.getByLabel("Term"), "Fall"); await page.getByLabel("Year").fill("2025");
  await page.getByRole("button", { name: "Save course" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("already have this course");
  await page.keyboard.press("Escape");
  page.on("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: /^Music Appreciation/ }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Music Appreciation/ })).toHaveCount(0, { timeout: 20000 });

  stage = "changed settings change the numbers";
  await page.getByRole("button", { name: "Degree settings" }).click();
  await choose(page.getByLabel(/^When I repeat/), "all");
  await page.getByLabel(/^Pass mark/).fill("50");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("heading", { name: "18 of 60 credits." })).toBeVisible({ timeout: 20000 });
  assert.deepEqual(errors, []);
  console.log("PASS: the Academic planner: start from profile, pasted transcript, progress, career order, prerequisites, failed course, duplicates, removal, settings, contrast, 390/1280 in both themes");
} catch (error) {
  await browser?.contexts()[0]?.pages()[0]?.screenshot({ caret: "initial", path: `${shots}/failed.png` }).catch(() => {});
  console.error(`FAIL during: ${stage}\n${error.stack}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  await db.query("delete from auth.users where id = $1", [user.id]).then(() => console.log("Temporary student removed."), () => {});
  await db.end().catch(() => {});
}
