// Live check of the learning plan by month on DEVELOPMENT only. A temporary student goes from the gaps in Career analysis
// to the plan, changes the weekly hours (saved), ticks a topic, puts the topics jobs ask for first, and returns to the map.
// The account is deleted afterwards.
//   PLAYWRIGHT_BASE_URL=http://localhost:3000 EXPECTED_SUPABASE_PROJECT_REF=<dev ref> node --env-file=.env scripts/verify-monthly-plan-live.mjs
import { choose } from "./choose.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { liveDb } from "./live-db.mjs";
import { chromium } from "@playwright/test";
import { expect } from "./live-expect.mjs";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
const expectedRef = process.env.EXPECTED_SUPABASE_PROJECT_REF;
const connection = (process.env.DIRECT_URL || process.env.DATABASE_URL || "").trim();
const shots = "test-results/monthly-plan-live";
const user = { id: randomUUID(), password: `Test-${randomUUID()}!` };
user.email = `${user.id}@careerforge.invalid`;
const db = liveDb({ connectionString: connection, connectionTimeoutMillis: 15000, statement_timeout: 15000 });
let browser;
let stage = "setup";

async function signIn(options = {}) {
  const context = await browser.newContext({ baseURL, viewport: { width: 1280, height: 900 }, ...options });
  const page = await context.newPage();
  await page.goto("/login");
  await page.getByLabel("Email address").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`^${baseURL}/(account|admin)$`), { timeout: 30000 });
  return { context, page };
}
const noOverflow = async page => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "no sideways scrolling");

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
  await db.query("update public.profiles set full_name = 'Rana Haddad', headline = 'Aspiring frontend developer', self_reported_skills = $2 where id = $1", [user.id, ["HTML", "Git"]]);
  browser = await chromium.launch({ channel: process.platform === "win32" ? "msedge" : "chromium", headless: true });
  await mkdir(shots, { recursive: true });

  stage = "from the gaps to the plan";
  const { page } = await signIn();
  await page.goto("/career-analysis?career=frontend");
  await page.getByRole("link", { name: "Plan these gaps by month" }).click();
  await expect(page).toHaveURL(/\/learning-roadmap\/frontend\?view=plan$/, { timeout: 30000 });
  const plan = page.getByRole("region", { name: "Your plan by month" }), summary = plan.getByRole("status");
  await expect(summary).toContainText("With 6 hours a week you finish in");
  await expect(plan.getByText(/Already on your profile:.*HTML/)).toBeVisible();
  await expect(plan.locator('[data-topic="html"]')).toHaveCount(0);
  const months = () => plan.getByRole("heading", { level: 3 }).count(), topics = async () => Number((await summary.innerText()).match(/^(\d+) topic/)[1]);
  const before = { months: await months(), topics: await topics() };
  assert.equal(await plan.locator("[data-topic]").count(), before.topics, "every topic of the sum is in a month");
  console.log((await summary.innerText()), "in", before.months, "months");

  stage = "include what the profile shows";
  await plan.getByRole("button", { name: "Include them" }).click();
  await expect(plan.locator('[data-topic="html"]')).toHaveCount(1);
  await plan.getByRole("button", { name: "Leave them out" }).click();
  await expect(plan.locator('[data-topic="html"]')).toHaveCount(0);

  stage = "more hours finish sooner, and are saved";
  const saved = () => page.waitForResponse(response => /\/api\/v1\/learning\/(progress|enrollments)$/.test(response.url()) && response.status() === 200, { timeout: 30000 });
  let answer = saved();
  await choose(plan.getByRole("combobox", { name: "Hours a week" }), "15");
  await answer;
  await expect(summary).toContainText("With 15 hours a week");
  assert.ok(await months() < before.months, "15 hours a week need fewer months than 6");
  assert.equal((await db.query("select weekly_hours from public.learning_enrollments where user_id = $1 and course_id = 'frontend'", [user.id])).rows[0].weekly_hours, 15);

  stage = "a tick shortens the plan";
  const first = plan.locator("[data-topic]").first(), id = await first.getAttribute("data-topic");
  answer = saved();
  await plan.getByRole("button", { name: /^Mark .* as done$/ }).first().click();
  await answer;
  await expect(plan.locator(`[data-topic="${id}"]`)).toHaveCount(0);
  assert.equal(await topics(), before.topics - 1);

  stage = "topics open in the plan and close back to it";
  await plan.locator("[data-topic]").first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page).toHaveURL(/topic=[a-z0-9-]+&view=plan$/);
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/frontend\?view=plan$/);
  await page.reload();
  await expect(summary).toContainText("With 15 hours a week");
  assert.equal(await topics(), before.topics - 1, "the plan is the same after a reload");

  stage = "jobs first";
  const jobsFirst = plan.getByRole("button", { name: "Jobs first" });
  await expect(jobsFirst).toBeVisible({ timeout: 40000 });
  await jobsFirst.click();
  await expect(plan.locator("li li").first()).toContainText(/of jobs/);
  assert.equal(await topics(), before.topics - 1, "another order, the same topics");
  await page.reload();
  await expect(plan.getByRole("button", { name: "Jobs first" })).toHaveAttribute("aria-pressed", "true", { timeout: 40000 });

  stage = "layout in both themes and sizes";
  for (const theme of ["dark", "light"]) for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(value => { localStorage.setItem("careerforge-theme", value); document.documentElement.dataset.theme = value; }, theme);
    await page.waitForTimeout(700);
    await noOverflow(page);
    await page.screenshot({ path: `${shots}/${theme}-${width}.png`, fullPage: true });
  }

  stage = "back to the map";
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole("button", { name: "Map", exact: true }).click();
  await expect(page).toHaveURL(/\/learning-roadmap\/frontend$/);
  await expect(page.getByRole("button", { name: "Mark HTML as done" })).toBeVisible();
  console.log("Monthly plan live test passed.");
} catch (error) {
  console.error(`Monthly plan live test failed at: ${stage}`);
  console.error(error.message);
  process.exitCode = 1;
} finally {
  try {
    await db.query("delete from auth.users where id = $1", [user.id]);
    console.log("Temporary account and its data removed.");
  } catch (error) { console.error("Cleanup failed:", error.message); process.exitCode = 1; }
  await db.end().catch(() => {});
  await browser?.close();
}
