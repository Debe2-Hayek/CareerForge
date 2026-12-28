// Live check of the Graduation simulator on DEVELOPMENT only, with a temporary student who is deleted at the end.
//   PLAYWRIGHT_BASE_URL=http://localhost:3000 EXPECTED_SUPABASE_PROJECT_REF=<dev ref> node --env-file=.env scripts/verify-simulator-live.mjs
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
const shots = "test-results/simulator-live";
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

  stage = "without a plan it points to the planner";
  await page.goto("/graduation-simulator");
  await expect(page.getByRole("heading", { name: "First, your courses" })).toBeVisible();

  stage = "a chain of courses gives a date";
  await db.query("insert into public.degree_plans (user_id, program, required_credits) values ($1, 'BS Computer Science', 30)", [user.id]);
  const add = (code, name, status, requires = []) => db.query("insert into public.plan_courses (user_id, code, name, credits, status, requires) values ($1, $2, $3, 3, $4, $5)", [user.id, code, name, status, requires]);
  await add("CS101", "Introduction to Programming", "passed"); await add("CS201", "Data Structures", "current", ["CS101"]);
  await add("CS320", "Database Systems", "planned", ["CS201"]); await add("CS330", "Software Engineering", "planned"); await add("CS410", "Machine Learning", "planned", ["MATH9"]); await add("CS499", "Senior Project", "planned", ["CS320"]);
  await page.reload();
  const title = page.locator("#result-title"), date = (await title.innerText()).trim();
  assert.match(date, /^(Fall|Spring) 20\d\d$/);
  await expect(page.getByText("CS410 needs MATH9, which is not in your plan.")).toBeVisible();
  await expect(page.getByText("12 credits of your degree have no course yet.")).toBeVisible();
  const course = name => page.locator("li", { has: page.getByRole("group", { name, exact: true }) });
  await expect(course("Data Structures")).toContainText("No room"); await expect(course("Software Engineering")).not.toContainText("No room");

  stage = "one failed course moves everything behind it";
  await course("Software Engineering").getByRole("button", { name: "I take it later" }).click();
  await expect(page.getByText("Still the same term. There is room for this.")).toBeVisible();
  await course("Data Structures").getByRole("button", { name: "I fail it" }).click();
  await expect(page.getByText("You graduate 1 term later.")).toBeVisible();
  await expect(title).toContainText(date);
  await expect(page.getByRole("list", { name: "Courses that carry the delay" }).getByRole("listitem")).toHaveText([/^CS201/, /^CS320/, /^CS499/]);

  stage = "pictures, contrast and width";
  for (const theme of ["dark", "light"]) for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(value => { document.documentElement.dataset.theme = value; }, theme);
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "no sideways scrolling");
    await page.screenshot({ caret: "initial", path: `${shots}/${theme}-${width}.png`, fullPage: true });
    await course("Data Structures").scrollIntoViewIfNeeded();
    await page.screenshot({ caret: "initial", path: `${shots}/view-${theme}-${width}.png` });
    await page.evaluate(axe);
    assert.deepEqual(await page.evaluate(() => window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] }).then(result => result.violations.map(item => `${item.id} ${item.nodes[0].target}`))), []);
  }
  await page.setViewportSize({ width: 1280, height: 900 });

  stage = "trying things saves nothing, and reset returns the date";
  assert.equal((await db.query("select 1 from public.plan_courses where user_id = $1 and (status = 'failed' or term is not null)", [user.id])).rowCount, 0);
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(title).toHaveText(date);
  await page.screenshot({ caret: "initial", path: `${shots}/before.png`, fullPage: true });

  stage = "a course offered once a year costs a year";
  await page.getByRole("link", { name: "Edit my courses" }).click();
  await page.getByRole("button", { name: /^Senior Project/ }).click();
  await page.getByRole("dialog").getByLabel("Spring", { exact: true }).check();
  await page.screenshot({ caret: "initial", path: `${shots}/offered.png` });
  await page.getByRole("button", { name: "Save course" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 15000 });
  assert.deepEqual((await db.query("select offered from public.plan_courses where user_id = $1 and code = 'CS499'", [user.id])).rows[0].offered, ["Spring"]);
  await page.getByRole("link", { name: /^See when you graduate/ }).click();
  await course("Senior Project").getByRole("button", { name: "I fail it" }).click();
  await expect(page.getByText("You graduate 2 terms later.")).toBeVisible();
  await expect(page.getByText("CS499 is only offered in Spring, so it waits longer.")).toBeVisible();

  stage = "Summer can be turned on";
  await page.getByLabel("I take Summer courses").check();
  await page.getByLabel("Most credits in a Summer").fill("9");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("rowheader", { name: /^Summer/ }).first()).toBeVisible({ timeout: 15000 });
  assert.equal(Number((await db.query("select summer_credits from public.degree_plans where user_id = $1", [user.id])).rows[0].summer_credits), 9);

  stage = "courses that need each other are explained";
  await db.query("update public.plan_courses set requires = '{CS499}' where user_id = $1 and code = 'CS320'", [user.id]);
  await page.reload();
  await expect(page.getByText(/need each other first, in a circle/)).toBeVisible();
  assert.deepEqual(errors, []);
  console.log("PASS: the Graduation simulator: no plan, date, room to slip, failed chain, nothing saved, reset, offered once a year, Summer, circle, contrast, 390/1280 in both themes");
} catch (error) {
  await browser?.contexts()[0]?.pages()[0]?.screenshot({ caret: "initial", path: `${shots}/failed.png` }).catch(() => {});
  console.error(`FAIL during: ${stage}\n${error.stack}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  await db.query("delete from auth.users where id = $1", [user.id]).then(() => console.log("Temporary student removed."), () => {});
  await db.end().catch(() => {});
}
