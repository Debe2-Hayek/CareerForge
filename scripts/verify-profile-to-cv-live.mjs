// Live check on DEVELOPMENT only: My profile makes the CV in one press, a CV that exists is asked about and kept first, and an empty profile is led to the start.
//   PLAYWRIGHT_BASE_URL=http://localhost:3000 EXPECTED_SUPABASE_PROJECT_REF=<dev ref> node --env-file=.env scripts/verify-profile-to-cv-live.mjs
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync, rmSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { expect } from "./live-expect.mjs";
import { liveDb } from "./live-db.mjs";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
const expectedRef = process.env.EXPECTED_SUPABASE_PROJECT_REF;
const connection = (process.env.DIRECT_URL || process.env.DATABASE_URL || "").trim();
const shots = "test-results/profile-to-cv-live";
const make = name => { const id = randomUUID(); return { id, name, email: `${id}@careerforge.invalid`, password: `Test-${randomUUID()}!` }; };
const [rana, other] = [make("Rana Haddad"), make("New Student")];
const db = liveDb({ connectionString: connection, connectionTimeoutMillis: 15000, statement_timeout: 30000 });
const axe = readFileSync("node_modules/axe-core/axe.min.js", "utf8");
let browser, stage = "setup";

async function createUser(user) {
  await db.query(`insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current, phone_change, phone_change_token, reauthentication_token)
    values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, extensions.crypt($3, extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '', '', '', '', '')`, [user.id, user.email, user.password]);
  await db.query("insert into auth.identities (id, provider_id, user_id, identity_data, provider, created_at, updated_at) values ($1, $2::text, $2::uuid, $3, 'email', now(), now())",
    [randomUUID(), user.id, JSON.stringify({ sub: user.id, email: user.email, email_verified: true })]);
  await db.query("update public.profiles set full_name = $2 where id = $1", [user.id, user.name]);
}
async function signIn(user, options = {}, theme = "dark") {
  const context = await browser.newContext({ baseURL, viewport: { width: 1280, height: 900 }, reducedMotion: "reduce", ...options });
  await context.addInitScript(value => localStorage.setItem("careerforge-theme", value), theme);
  const page = await context.newPage();
  await page.goto("/login");
  await page.getByLabel("Email address").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(`${baseURL}/account`, { timeout: 40000 });
  return { context, page };
}
const violations = async page => { await page.evaluate(axe); return page.evaluate(() => window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] }).then(result => result.violations.map(item => `${item.id} ${item.nodes[0].html.slice(0, 160)} ${item.nodes[0].failureSummary?.slice(0, 160)}`))); };

try {
  if (!expectedRef || !connection) throw new Error("Set EXPECTED_SUPABASE_PROJECT_REF and a database URL.");
  if (expectedRef === "gmrribyxcpcmqlqhdwea") throw new Error("Never run this against production.");
  const url = new URL(connection);
  if (!url.hostname.includes(expectedRef) && !decodeURIComponent(url.username).endsWith(`.${expectedRef}`)) throw new Error("DATABASE_PROJECT_MISMATCH");
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL?.includes(expectedRef)) throw new Error("API_PROJECT_MISMATCH");
  await db.connect();
  for (const user of [rana, other]) await createUser(user);
  await db.query("update public.profiles set headline = 'Backend developer', location = 'Beirut, Lebanon', bio = 'I like building APIs.', self_reported_skills = '{Python,SQL,Git}' where id = $1", [rana.id]);
  await db.query("insert into public.education_records (user_id, request_id, institution, degree, start_date, is_current) values ($1, $2, 'Example University', 'BSc Computer Science', '2023-09-01', true)", [rana.id, randomUUID()]);
  await db.query("insert into public.experience_records (user_id, request_id, company, role, description) values ($1, $2, 'Cedar Studio', 'Backend Intern', 'Built the booking API. Wrote tests.')", [rana.id, randomUUID()]);
  browser = await chromium.launch({ channel: process.platform === "win32" ? "msedge" : "chromium", headless: true });
  rmSync(shots, { recursive: true, force: true });
  await mkdir(shots, { recursive: true });

  const site = async user => (await db.query("select draft from public.portfolio_sites where user_id = $1", [user.id])).rows[0]?.draft ?? null;
  const overflow = page => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

  stage = "My profile makes the CV in one press";
  const { page } = await signIn(rana);
  const errors = []; page.on("pageerror", error => errors.push(error.message));
  await page.waitForLoadState("networkidle");
  const row = page.locator(".overview-row").filter({ hasText: "Your profile is enough for a CV" });
  await page.screenshot({ path: `${shots}/1-profile-dark.png` });
  await row.getByRole("link", { name: "Make my CV" }).click();
  const ready = page.getByRole("region", { name: "Your CV is ready" });
  await expect(ready).toContainText("Click any text to change it", { timeout: 30000 });
  await expect(page).toHaveURL(`${baseURL}/documents`);
  const paper = page.locator(".pb .cv");
  for (const text of ["Rana Haddad", "Example University", "Sep 2023 – Present", "Cedar Studio", "Built the booking API.", "Python"]) await expect(paper).toContainText(text);
  for (const text of ["Sara", "sara.khoury", "Google", "not provided"]) await expect(page.locator(".pb")).not.toContainText(text);
  assert.match(await page.locator("#raw").inputValue(), /My name is Rana Haddad/);
  assert.equal((await site(rana)).data.name, "Rana Haddad");
  await expect(page.getByRole("region", { name: "Add your CV to My profile?" })).toHaveCount(0);
  assert.deepEqual(await violations(page), []);
  await page.screenshot({ path: `${shots}/2-made-dark.png` });
  const pdf = await page.pdf({ format: "A4" });
  assert.equal(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)?.length, 1, "the boxes of the page are not printed");

  stage = "a change stays, also after a reload";
  await ready.getByRole("button", { name: "OK" }).click();
  await page.getByRole("tab", { name: "International" }).click();
  const summary = page.locator(".cv.ats h2:has-text('Summary') + p");
  await summary.fill("My own new words."); await summary.blur();
  await expect.poll(async () => (await site(rana)).data.summary).toBe("My own new words.");
  await page.goto("/documents?from=profile", { waitUntil: "networkidle" });
  await expect(page.getByText("Saved").or(page.getByText("Autosave on")).first()).toBeVisible();
  assert.equal((await site(rana)).data.summary, "My own new words.", "an old link never replaces a CV");

  stage = "making it again asks first and keeps the CV before";
  const menu = async () => { await page.getByLabel("More document tools").click(); await page.getByRole("button", { name: "Make it again from My profile" }).click(); };
  await menu();
  const ask = page.getByRole("dialog", { name: "Make your CV again from My profile?" });
  await expect(ask).toContainText("kept under Versions");
  assert.deepEqual(await violations(page), []);
  await page.screenshot({ path: `${shots}/3-again-dark.png` });
  await ask.getByRole("button", { name: "Keep my CV" }).click();
  await expect(ask).toHaveCount(0);
  assert.equal((await site(rana)).data.summary, "My own new words.");
  await menu();
  await page.route("**/api/v1/cv-versions", route => route.fulfill({ status: 503, body: "{}" }));
  await ask.getByRole("button", { name: "Make it again" }).click();
  await expect(page.locator(".builder-message")).toContainText("nothing was changed");
  assert.equal((await site(rana)).data.summary, "My own new words.");
  await page.unroute("**/api/v1/cv-versions");
  await menu();
  await ask.getByRole("button", { name: "Make it again" }).click();
  await expect(ready).toBeVisible({ timeout: 30000 });
  const now = await site(rana);
  assert.deepEqual([now.data.summary, now.cvStyle], ["I like building APIs.", "ats"]);
  const kept = (await db.query("select state from public.cv_versions where user_id = $1 and name = 'Before making it from My profile'", [rana.id])).rows;
  assert.deepEqual(kept.map(item => item.state.data.summary), ["My own new words."]);

  stage = "a student with an empty profile is led to the start";
  for (const [theme, width] of [["dark", 1280], ["light", 390], ["dark", 320]]) {
    const t = await signIn(other, { viewport: { width, height: 900 } }, theme);
    await expect(t.page.locator(".overview-row").filter({ hasText: "Your CV comes from this page" })).toBeVisible();
    await t.page.goto("/documents", { waitUntil: "networkidle" });
    const begin = t.page.getByRole("region", { name: "Start in My profile" });
    await expect(begin.getByRole("link", { name: "Fill in My profile" })).toHaveAttribute("href", "/account");
    assert.ok(await overflow(t.page) <= 0, `no sideways scroll at ${width}`);
    await t.page.screenshot({ path: `${shots}/4-empty-${theme}-${width}.png` });
    await begin.getByRole("button", { name: "Write notes instead" }).click();
    await expect(t.page.locator("#raw")).toBeFocused();
    await expect(begin).toHaveCount(0);
    await t.context.close();
  }

  stage = "the CV page offers the same, in light and on a phone";
  for (const width of [1280, 390]) {
    await db.query("delete from public.portfolio_sites where user_id = $1", [rana.id]);
    const t = await signIn(rana, { viewport: { width, height: 900 } }, "light");
    await t.page.goto("/documents", { waitUntil: "networkidle" });
    const begin = t.page.getByRole("region", { name: "Make your CV from My profile" });
    await expect(begin).toContainText("1 degree, 1 job, 3 skills");
    await t.page.screenshot({ path: `${shots}/5-offer-light-${width}.png` });
    await begin.getByRole("button", { name: "Make my CV" }).click();
    await expect(t.page.getByRole("region", { name: "Your CV is ready" })).toBeVisible({ timeout: 30000 });
    assert.ok(await overflow(t.page) <= 0, `no sideways scroll at ${width}`);
    assert.ok((await t.page.locator(".pb .cv").boundingBox()).y < 900, `the new CV is in view at ${width}`);
    await t.page.screenshot({ path: `${shots}/6-made-light-${width}.png` });
    await t.context.close();
  }
  assert.deepEqual(errors, []);
  console.log("PASS: one press makes the CV from My profile, and no CV is ever replaced without asking.");
} catch (error) {
  console.error(`Profile to CV live test failed at: ${stage}\n${error.message}`);
  process.exitCode = 1;
} finally {
  await browser?.close().catch(() => {});
  try { for (const user of [rana, other]) await db.query("delete from auth.users where id = $1", [user.id]); console.log("Temporary accounts removed."); }
  catch (error) { console.error("Clean-up failed:", error.message); process.exitCode = 1; }
  await db.end().catch(() => {});
}
