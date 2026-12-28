// Live check of every published question pool on DEVELOPMENT only: a temporary student takes the check of each skill in the
// browser, sees every question and option exactly as written, passes, and ends with the skill Verified.
//   PLAYWRIGHT_BASE_URL=http://localhost:3000 EXPECTED_SUPABASE_PROJECT_REF=<dev ref> node --env-file=.env scripts/verify-skill-pools-live.mjs
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { liveDb } from "./live-db.mjs";
import { chromium } from "@playwright/test";
import { expect } from "./live-expect.mjs";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
const expectedRef = process.env.EXPECTED_SUPABASE_PROJECT_REF;
const connection = (process.env.DIRECT_URL || process.env.DATABASE_URL || "").trim();
const shots = "test-results/skill-pools-live";
const student = (() => { const id = randomUUID(); return { id, role: "student", email: `${id}@careerforge.invalid`, password: `Test-${randomUUID()}!` }; })();
const db = liveDb({ connectionString: connection, connectionTimeoutMillis: 15000, statement_timeout: 15000 });
let browser;
let stage = "setup";

async function createUser(user, name, skills) {
  await db.query(`insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current, phone_change, phone_change_token, reauthentication_token)
    values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, extensions.crypt($3, extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '', '', '', '', '')`, [user.id, user.email, user.password]);
  await db.query(`insert into auth.identities (id, provider_id, user_id, identity_data, provider, created_at, updated_at) values ($1, $2::text, $2::uuid, $3, 'email', now(), now())`,
    [randomUUID(), user.id, JSON.stringify({ sub: user.id, email: user.email, email_verified: true })]);
  await db.query("update public.profiles set full_name = $2, headline = 'Test', self_reported_skills = $3, role = $4 where id = $1", [user.id, name, skills, user.role]);
}
async function signIn(user, options = {}) {
  const context = await browser.newContext({ baseURL, viewport: { width: 1280, height: 900 }, ...options });
  const page = await context.newPage();
  await page.goto("/login");
  await page.getByLabel("Email address").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`^${baseURL}/(account|admin)$`), { timeout: 30000 });
  return { context, page };
}

try {
  if (!expectedRef || !connection) throw new Error("Set EXPECTED_SUPABASE_PROJECT_REF and a database URL.");
  if (expectedRef === "gmrribyxcpcmqlqhdwea") throw new Error("Never run this against production.");
  const url = new URL(connection);
  if (!url.hostname.includes(expectedRef) && !decodeURIComponent(url.username).endsWith(`.${expectedRef}`)) throw new Error("DATABASE_PROJECT_MISMATCH");
  await db.connect();
  const { rows: banks } = await db.query("select * from (select distinct on (lower(skill)) skill, questions from careerforge_internal.skill_check_banks order by lower(skill), version desc) b where jsonb_array_length(questions) >= 20 order by skill");
  assert.ok(banks.length >= 6, `six pools expected, found ${banks.length}`);

  stage = "every pool is complete";
  for (const { skill, questions } of banks) {
    assert.ok(new Set(questions.map(q => q.topic)).size >= 5, `${skill}: five topics`);
    assert.equal(new Set(questions.map(q => q.id)).size, questions.length, `${skill}: ids`);
    for (const q of questions) assert.ok(new Set(q.options.map(o => o.trim().toLowerCase())).size === 3 && [0, 1, 2].includes(q.answer) && q.id.length <= 8, `${skill} ${q.id}`);
  }

  await createUser(student, "Rana Haddad", banks.map(bank => bank.skill));
  browser = await chromium.launch({ channel: process.platform === "win32" ? "msedge" : "chromium", headless: true });
  await mkdir(shots, { recursive: true });
  const { page } = await signIn(student, { reducedMotion: "reduce" });
  for (const { skill, questions } of banks) {
    stage = `take the ${skill} check`;
    // The real one-minute pause between attempts has its own test; here time is moved instead of waited for.
    await db.query("update public.skill_check_attempts set taken_at = taken_at - interval '2 minutes' where user_id = $1", [student.id]);
    await db.query("update public.skill_check_sessions set started_at = started_at - interval '2 minutes', deadline_at = deadline_at - interval '2 minutes' where user_id = $1", [student.id]);
    await page.goto(`/skill-checks?skill=${encodeURIComponent(skill)}`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Start the check" }).click();
    const topics = new Set();
    for (let n = 1; n <= 5; n++) {
      await expect(page.locator(".check-step")).toContainText(`Question ${n} of 5`);
      const prompt = await page.locator(".check-question legend h2").innerText();
      const question = questions.find(item => item.prompt === prompt);
      assert.ok(question, `shown as written: ${prompt}`);
      topics.add(question.topic);
      for (const option of question.options) await expect(page.locator(".check-option").filter({ has: page.getByText(option, { exact: true }) }).first()).toBeVisible();
      await page.locator(".check-option").filter({ has: page.getByText(question.options[question.answer], { exact: true }) }).first().click();
      if (n === 1) await page.screenshot({ path: `${shots}/${skill}.png` });
      await page.getByRole("button", { name: n < 5 ? "Next" : "Review answers", exact: true }).click();
    }
    assert.equal(topics.size, 5, "one question per topic");
    await page.getByRole("button", { name: "Send answers" }).click();
    await expect(page.getByRole("heading", { name: `${skill} is now Verified` })).toBeVisible();
  }
  stage = "all are Verified";
  await page.goto("/skill-checks", { waitUntil: "networkidle" });
  await expect(page.locator(".check-state", { hasText: "Verified" })).toHaveCount(banks.length);
  for (const [theme, width] of [["dark", 1280], ["light", 1280], ["light", 390]]) {
    await page.evaluate(value => localStorage.setItem("careerforge-theme", value), theme);
    await page.setViewportSize({ width, height: 900 });
    await page.reload({ waitUntil: "networkidle" });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "no sideways scrolling");
    await page.screenshot({ path: `${shots}/all-${theme}-${width}.png`, fullPage: true });
  }
  console.log(`Skill pools live check passed: ${banks.map(bank => bank.skill).join(", ")}.`);
} catch (error) {
  console.error(`Skill pools live check failed at: ${stage}`);
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await db.query("delete from public.skill_check_sessions where user_id = $1", [student.id]).catch(() => {});
  await db.query("delete from auth.users where id = $1", [student.id]).catch(error => { console.error("Cleanup failed:", error.message); process.exitCode = 1; });
  await db.end().catch(() => {});
  await browser?.close();
}
