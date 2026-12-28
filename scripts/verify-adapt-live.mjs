// Live check of "Adapt this project to me" on DEVELOPMENT only, with a temporary student who is deleted at the end.
//   PLAYWRIGHT_BASE_URL=http://localhost:3100 EXPECTED_SUPABASE_PROJECT_REF=<dev ref> node --env-file=.env scripts/verify-adapt-live.mjs
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { liveDb } from "./live-db.mjs";
import { chromium } from "@playwright/test";
import { expect } from "./live-expect.mjs";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
const expectedRef = process.env.EXPECTED_SUPABASE_PROJECT_REF;
const connection = (process.env.DIRECT_URL || process.env.DATABASE_URL || "").trim();
const shots = "test-results/adapt-live";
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
  await db.query("update public.profiles set full_name = 'Rana Haddad', headline = 'Aspiring backend developer', self_reported_skills = $2 where id = $1", [user.id, ["Python", "Git"]]);
  browser = await chromium.launch({ channel: process.platform === "win32" ? "msedge" : "chromium", headless: true });
  await mkdir(shots, { recursive: true });

  stage = "adapt a brief with a theme";
  const path = "/learning-roadmap/backend?project=expense-tracker-api";
  const s = await signIn();
  await s.page.goto(path);
  const panel = s.page.getByRole("dialog", { name: "Expense tracker API" });
  await panel.getByLabel("Theme (optional)").fill("a football club");
  await panel.getByRole("button", { name: "Adapt with AI" }).click();
  const version = panel.getByRole("region", { name: /^Your version: a football club/ });
  await expect(version).toBeVisible({ timeout: 90000 });
  console.log(/test AI/i.test(await version.innerText()) ? "Mode: development test AI (no credits used)" : "Mode: real AI");
  await expect(version.getByText(/Saved to your account/)).toBeVisible();
  assert.equal(/98765|Invented step/.test(await version.innerText()), false, "unsupported text is removed");
  assert.ok(await version.getByRole("list", { name: "Gaps this step practises" }).count() >= 1);
  assert.equal((await version.innerText()).includes("Python is"), false);
  await expect(panel.getByRole("heading", { name: "The original brief" })).toBeVisible();

  stage = "it is still there after a refresh, and the same request is not counted again";
  await s.page.reload();
  await expect(version).toBeVisible({ timeout: 15000 });
  await version.getByRole("button", { name: "Adapt again" }).click();
  await expect(version.getByText(/no AI request was used/)).toBeVisible({ timeout: 30000 });
  assert.equal((await db.query("select count(*)::int n from public.ai_runs where user_id = $1 and feature = 'project_adapt'", [user.id])).rows[0].n, 1);

  stage = "phone and light theme";
  for (const [name, options] of [["phone", { viewport: { width: 390, height: 844 } }], ["light", {}], ["dark", {}]]) {
    const v = await signIn(options);
    if (name === "light") await v.page.evaluate(() => localStorage.setItem("careerforge-theme", "light"));
    await v.page.goto(path);
    await expect(v.page.getByRole("region", { name: /^Your version/ })).toBeVisible({ timeout: 15000 });
    await v.page.waitForTimeout(800);
    await noOverflow(v.page);
    assert.equal(await v.page.locator("dialog[open]").evaluate(box => box.scrollWidth <= box.clientWidth), true, "the panel does not scroll sideways");
    await v.page.screenshot({ path: `${shots}/${name}.png` });
    await v.context.close();
  }

  stage = "removing it brings the brief back";
  await version.getByRole("button", { name: "Remove my version" }).click();
  await expect(panel.getByRole("button", { name: "Adapt with AI" })).toBeVisible({ timeout: 15000 });
  assert.equal((await db.query("select count(*)::int n from public.project_adaptations where user_id = $1", [user.id])).rows[0].n, 0);
  await s.page.screenshot({ path: `${shots}/empty.png` });

  stage = "signed-out API is refused";
  const anonymous = await browser.newContext({ baseURL });
  assert.equal((await anonymous.request.post("/api/v1/learning/adapt-project", { headers: { Origin: baseURL }, data: { roadmapId: "backend", projectId: "expense-tracker-api" } })).status(), 401);
  await anonymous.close();
  console.log("Adapt project live test passed.");
} catch (error) {
  console.error(`Adapt project live test failed at: ${stage}`);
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
