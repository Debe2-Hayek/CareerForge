// Live check on DEVELOPMENT only: what the CV says goes to My profile after the student's yes, without doubles, and filling in the profile is clear.
//   PLAYWRIGHT_BASE_URL=http://localhost:3000 EXPECTED_SUPABASE_PROJECT_REF=<dev ref> node --env-file=.env scripts/verify-cv-to-profile-live.mjs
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
const shots = "test-results/cv-to-profile-live";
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
const cv = JSON.stringify({ notes: "private notes", theme: "indigo", custom: null, mode: "dark", photo: null, cvPhoto: true, cvStyle: "ats", data: {
  name: rana.name, role: "Backend developer", summary: "I build payment APIs in Java.", email: "rana@example.invalid", phone: "+961 1 000 000", linkedin: "", github: "", website: "", location: "Beirut, Lebanon",
  experience: [{ company: "Cedar Studio", title: "Backend Intern", period: "Jun 2025 – Aug 2025", bullets: ["Built the booking API.", "Wrote tests."] }], activities: [],
  education: [{ school: "Example University", degree: "BSc Computer Science", period: "Sep 2023 – Present" }, { school: "Cedar School", degree: "High school diploma", period: "2023" }],
  skills: ["Java", "SQL", "New skill", "Git"], languages: ["Arabic"], projects: [{ name: "Study planner", description: "Plans a week of study." }] } });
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
  await db.query("insert into public.portfolio_sites (user_id, draft) values ($1, $2)", [rana.id, cv]);
  // One degree is in the profile already, and so is one skill and a headline of her own.
  await db.query("insert into public.education_records (user_id, request_id, institution, degree) values ($1, $2, 'Cedar School', 'High school diploma')", [rana.id, randomUUID()]);
  await db.query("update public.profiles set headline = 'My own headline', self_reported_skills = '{sql}' where id = $1", [rana.id]);
  browser = await chromium.launch({ channel: process.platform === "win32" ? "msedge" : "chromium", headless: true });
  rmSync(shots, { recursive: true, force: true });
  await mkdir(shots, { recursive: true });

  const counts = async () => (await db.query("select (select count(*)::int from public.education_records where user_id = $1) as education, (select count(*)::int from public.experience_records where user_id = $1) as experience", [rana.id])).rows[0];
  const own = async () => (await db.query("select * from public.profiles where id = $1", [rana.id])).rows[0];

  stage = "the CV page offers what is new, and saves nothing by itself";
  const { page } = await signIn(rana);
  const errors = []; page.on("pageerror", error => errors.push(error.message));
  await page.goto("/documents", { waitUntil: "networkidle" });
  const offer = page.getByRole("region", { name: "Add your CV to My profile?" });
  await expect(offer).toContainText("8 details are not in your profile yet");
  await page.screenshot({ path: `${shots}/1-offer-dark.png` });
  await offer.getByRole("button", { name: "Look and choose" }).click();
  const dialog = page.getByRole("dialog", { name: "Add your CV to My profile" });
  await expect(dialog.getByRole("heading", { name: "Choose what goes to My profile" })).toBeFocused();
  await expect(dialog).toContainText("Cedar Studio");
  await expect(dialog).not.toContainText("Cedar School");
  await expect(dialog.getByRole("checkbox", { name: "New skill", exact: true })).toHaveCount(0);
  await expect(dialog).not.toContainText("+961");
  await expect(dialog.getByRole("checkbox", { name: /Headline/ })).not.toBeChecked();
  await expect(dialog.getByRole("checkbox", { name: /Location/ })).toBeChecked();
  assert.deepEqual(await violations(page), []);
  await page.screenshot({ path: `${shots}/2-review-dark.png` });
  await dialog.getByRole("button", { name: "Don't save" }).click();
  await expect(dialog).toHaveCount(0);
  assert.deepEqual([await counts(), (await own()).location], [{ education: 1, experience: 0 }, ""]);

  stage = "only what is ticked is saved";
  await offer.getByRole("button", { name: "Look and choose" }).click();
  await dialog.getByRole("checkbox", { name: "Git", exact: true }).uncheck();
  await dialog.getByRole("button", { name: /^Save \d+ to my profile$/ }).click();
  await expect(dialog.locator(".profile-ai-done")).toContainText("Saved 7 items", { timeout: 30000 });
  await page.screenshot({ path: `${shots}/3-saved-dark.png` });
  const saved = await own();
  assert.deepEqual([saved.headline, saved.location, saved.bio, [...saved.self_reported_skills].sort()], ["My own headline", "Beirut, Lebanon", "I build payment APIs in Java.", ["Java", "sql"]]);
  assert.deepEqual(await counts(), { education: 2, experience: 1 });
  const job = (await db.query("select company, role, description, start_date::text, end_date::text, is_current from public.experience_records where user_id = $1", [rana.id])).rows[0];
  assert.deepEqual(job, { company: "Cedar Studio", role: "Backend Intern", description: "Built the booking API.\nWrote tests.", start_date: "2025-06-01", end_date: "2025-08-01", is_current: false });
  await dialog.getByRole("button", { name: "Close" }).click();

  stage = "not now is remembered, and a change in the CV is offered again";
  await expect(offer).toContainText("1 detail is not in your profile yet");
  await offer.getByRole("button", { name: "Not now" }).click();
  await expect(offer).toHaveCount(0);
  await page.goto("/account", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1, name: "Your profile" })).toBeVisible();
  await expect(offer).toHaveCount(0);
  await db.query("update public.portfolio_sites set draft = jsonb_set(draft, '{data,skills}', '[\"Java\",\"SQL\",\"Git\",\"Docker\"]') where user_id = $1", [rana.id]);
  await page.reload({ waitUntil: "networkidle" });
  await expect(offer).toContainText("2 details are not in your profile yet");

  stage = "My profile takes it over without leaving the page";
  await offer.getByRole("button", { name: "Look and choose" }).click();
  await dialog.getByRole("button", { name: "Save 2 to my profile" }).click();
  await expect(dialog.locator(".profile-ai-done")).toContainText("Saved 2 items", { timeout: 30000 });
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(offer).toHaveCount(0);
  assert.deepEqual([...(await own()).self_reported_skills].sort(), ["Docker", "Git", "Java", "sql"]);
  await expect(page.locator(".overview-row a[href='/documents']")).toHaveText(/Continue my CV/);

  stage = "the menu asks again at any time; everything there says so";
  await page.goto("/documents", { waitUntil: "networkidle" });
  await page.getByLabel("More document tools").click();
  await page.getByRole("button", { name: "Add this CV to My profile" }).click();
  await expect(dialog).toContainText("Replaces: My own headline");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);

  stage = "the example person is never offered";
  await db.query("update public.portfolio_sites set draft = jsonb_set(draft, '{data,email}', '\"sara.khoury@email.com\"') where user_id = $1", [rana.id]);
  await page.reload({ waitUntil: "networkidle" });
  await expect(offer).toHaveCount(0);
  await page.getByLabel("More document tools").click();
  await page.getByRole("button", { name: "Add this CV to My profile" }).click();
  await expect(dialog).toContainText("This is still the example person");
  await dialog.getByRole("button", { name: "OK" }).click();

  stage = "a new student: one choice, three steps, and a button that always answers";
  for (const [theme, width] of [["dark", 1280], ["light", 1280], ["dark", 390], ["light", 390], ["light", 320]]) {
    const t = await signIn(other, { viewport: { width, height: 900 } }, theme);
    await t.page.waitForLoadState("networkidle");
    const box = t.page.locator(".profile-cv-start");
    await expect(box.getByRole("heading", { name: "Fill in your profile" })).toBeVisible();
    assert.ok(await t.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no sideways scroll at ${width}`);
    await box.screenshot({ path: `${shots}/4-start-${theme}-${width}.png` });
    assert.deepEqual(await violations(t.page), []);
    await box.getByRole("button", { name: "Read my CV with AI" }).click();
    await expect(box.getByRole("alert")).toContainText("Choose your CV first");
    await box.getByText("I have no CV yet").click();
    await box.getByLabel("Write about yourself").fill("I study computer science at Example University and I know Python.");
    await expect(box.getByText("Next: tick the box.")).toBeVisible();
    await box.getByRole("button", { name: "Suggest my details" }).click();
    await expect(box.getByRole("alert")).toContainText("Tick the box first");
    await expect(box.getByRole("checkbox", { name: /I agree to send my text to OpenRouter/ })).toBeFocused();
    await box.getByRole("checkbox").check();
    await expect(box.getByText("Ready. It takes about half a minute.")).toBeVisible();
    await box.screenshot({ path: `${shots}/5-write-${theme}-${width}.png` });
    await t.context.close();
  }

  stage = "light pictures";
  await db.query("update public.portfolio_sites set draft = $2 where user_id = $1", [rana.id, cv]);
  await db.query("update public.profiles set self_reported_skills = '{}', location = '' where id = $1", [rana.id]);
  for (const width of [1280, 390]) {
    const t = await signIn(rana, { viewport: { width, height: 900 } }, "light");
    await t.page.waitForLoadState("networkidle");
    await t.page.screenshot({ path: `${shots}/6-profile-light-${width}.png`, fullPage: true });
    await t.page.getByRole("button", { name: "Look and choose" }).click();
    await expect(t.page.getByRole("dialog", { name: "Add your CV to My profile" })).toBeVisible();
    await t.page.screenshot({ path: `${shots}/7-review-light-${width}.png` });
    await t.context.close();
  }
  assert.deepEqual(errors, []);
  console.log("PASS: the CV goes to My profile only as the student ticks it.");
} catch (error) {
  console.error(`CV to profile live test failed at: ${stage}\n${error.message}`);
  process.exitCode = 1;
} finally {
  await browser?.close().catch(() => {});
  try { for (const user of [rana, other]) await db.query("delete from auth.users where id = $1", [user.id]); console.log("Temporary accounts removed."); }
  catch (error) { console.error("Clean-up failed:", error.message); process.exitCode = 1; }
  await db.end().catch(() => {});
}
