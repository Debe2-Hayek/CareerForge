// Live check of "Add a job" on DEVELOPMENT only, with a temporary student who is deleted at the end: text, link, screenshot and typing,
// what is missing, saving, the page of the job, editing, Undo, a scam, and the looks in dark and light at 1280 and 390.
//   PLAYWRIGHT_BASE_URL=http://localhost:3000 EXPECTED_SUPABASE_PROJECT_REF=<dev ref> node --env-file=.env scripts/verify-own-jobs-live.mjs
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
const shots = "test-results/own-jobs-live";
const user = { id: randomUUID(), password: `Test-${randomUUID()}!` };
user.email = `${user.id}@careerforge.invalid`;
const db = liveDb({ connectionString: connection, connectionTimeoutMillis: 15000, statement_timeout: 15000 });
const axe = readFileSync("node_modules/axe-core/axe.min.js", "utf8");
const advert = `https://www.linkedin.com/jobs/view/4400112233

Title: Junior Backend Developer
Company: Cedar Labs
Place: Beirut, Lebanon

We are a small team in Hamra that builds booking software for clinics.
What you will do:
- Build and test REST APIs in Python
- Write SQL queries and keep our Docker images small
Full-time, hybrid. Skills: Python, SQL, Docker, Odoo
Last day: 2099-01-15`;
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
  const context = await browser.newContext({ baseURL, viewport: { width: 1280, height: 900 }, colorScheme: "dark", reducedMotion: "reduce", permissions: ["clipboard-read", "clipboard-write"] });
  const page = await context.newPage(), errors = [];
  page.on("pageerror", error => errors.push(error.message));
  // Playwright itself adds the caret colour; the unknown address answers 404 on purpose.
  page.on("console", message => { if (message.type() === "error" && !/caret-color|404/.test(message.text())) errors.push(message.text().slice(0, 300)); });
  await page.goto("/login");
  await page.getByLabel("Email address").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/account$/, { timeout: 30000 });
  const look = async name => {
    for (const theme of ["dark", "light"]) for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(value => { document.documentElement.dataset.theme = value; }, theme);
      await page.waitForTimeout(350);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${name} ${width}: no sideways scrolling`);
      await page.evaluate(axe);
      assert.deepEqual(await page.evaluate(() => window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] }).then(result => result.violations.map(item => `${item.id} ${item.nodes[0].target}`))), [], `${name} ${theme} ${width}`);
      await page.screenshot({ path: `${shots}/${name}-${theme}-${width}.png`, fullPage: true });
    }
    await page.setViewportSize({ width: 1280, height: 900 });
  };

  const own = async () => (await db.query("select j.*, s.status from public.job_postings j join public.saved_jobs s on s.job_id = j.id where j.owner_id = $1 order by j.created_at", [user.id])).rows;
  const box = page.getByLabel("Paste the job here"), readIt = page.getByRole("button", { name: "Read the job" }), field = name => page.getByLabel(name, { exact: true });
  const open = async () => { await page.goto("/applications/add", { waitUntil: "networkidle" }); };

  stage = "the way there";
  await page.goto("/applications", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Add a job" }).first().click();
  await expect(page.getByRole("heading", { name: "Add a job", level: 1 })).toBeVisible();
  await expect(readIt).toBeDisabled();
  await look("1-empty");

  stage = "a link of a site that forbids reading";
  await box.fill("https://www.linkedin.com/jobs/view/4400112233"); await readIt.click();
  await expect(page.getByRole("alert").filter({ hasText: "We can't open this page for you" })).toBeVisible({ timeout: 30000 });
  await expect(box).toBeFocused();
  assert.equal(await box.inputValue(), "https://www.linkedin.com/jobs/view/4400112233\n\n", "the link is kept as the first line");
  await page.screenshot({ path: `${shots}/2-link.png`, fullPage: true });

  stage = "text";
  await box.fill(advert); await readIt.click();
  await expect(page.getByRole("heading", { name: "Is this right?" })).toBeFocused({ timeout: 40000 });
  await expect(field("Job title")).toHaveValue("Junior Backend Developer"); await expect(field("Company")).toHaveValue("Cedar Labs");
  await expect(field("Place")).toHaveValue("Beirut, Lebanon"); await expect(field("Where to apply")).toHaveValue("https://www.linkedin.com/jobs/view/4400112233");
  for (const skill of ["Python", "SQL", "Docker", "Odoo"]) await expect(page.getByRole("button", { name: `Remove ${skill}`, exact: true })).toBeVisible();
  assert.equal(await page.getByText("Time travel").count(), 0, "an invented skill is dropped");
  await expect(page.getByText("Hybrid · Full-time · Entry level · until 15 Jan")).toBeVisible();
  await look("3-check");

  stage = "a field that is wrong";
  await field("Company").fill(""); await page.getByRole("button", { name: "Save to My jobs" }).click();
  await expect(page.getByText("Write the company.")).toBeVisible(); await expect(field("Company")).toBeFocused();
  await field("Company").fill("Cedar Labs"); await page.getByRole("button", { name: "Save to My jobs" }).click();
  await expect(page).toHaveURL(/\/applications\/own-[0-9a-f]{24}$/, { timeout: 30000 });
  let [job] = await own();
  assert.deepEqual([job.title, job.company, job.work_mode, job.employment_type, job.experience_level, job.region, job.field, job.status, job.salary_text], ["Junior Backend Developer", "Cedar Labs", "Hybrid", "Full-time", "entry", "lebanon", "software", "Saved", null]);

  stage = "the page of the job";
  await expect(page.getByRole("heading", { name: "Write my application" })).toBeVisible();
  await expect(page.getByText("Cedar Labs · Beirut, Lebanon · Added by you")).toBeVisible();
  await expect(page.getByText("booking software for clinics")).toBeVisible();
  await look("4-job");

  stage = "write for it";
  await page.getByRole("button", { name: "Start writing" }).click();
  await expect(page.getByText("Waiting for you").or(page.getByRole("heading", { name: /^(Nothing is written yet|This job )/ })).first()).toBeVisible({ timeout: 90000 });

  stage = "edit: an email address instead of the link";
  await page.goto(`/applications/${job.id}`, { waitUntil: "networkidle" });
  const about = page.locator("details").filter({ hasText: "About this job" }).first();
  if (!await page.getByRole("link", { name: "Edit the job" }).isVisible()) await about.locator("summary").first().click();
  await page.getByRole("link", { name: "Edit the job" }).click();
  await expect(page.getByRole("heading", { name: "Edit the job" })).toBeVisible();
  await expect(field("Last day to apply")).toHaveValue("2099-01-15");
  await field("Where to apply").fill("jobs@cedarlabs.example"); await field("Job title").fill("Backend Developer"); await choose(page.locator("#own-type"), "Internship");
  await look("5-edit");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { name: "Backend Developer", level: 1 })).toBeVisible({ timeout: 30000 });
  [job] = await own(); assert.deepEqual([job.apply_email, job.apply_url, job.employment_type], ["jobs@cedarlabs.example", null, "Internship"]);
  await db.query("update public.application_packages set status = 'approved' where user_id = $1 and job_id = $2 and state->'result' is not null and state->>'result' is not null", [user.id, job.id]);
  await page.reload({ waitUntil: "networkidle" });
  if ((await db.query("select status from public.application_packages where user_id = $1", [user.id])).rows[0]?.status === "approved") {
    await expect(page.getByRole("link", { name: "Write the email" })).toHaveAttribute("href", /^mailto:jobs@cedarlabs\.example\?subject=Backend%20Developer/);
    await page.screenshot({ path: `${shots}/6-send.png`, fullPage: true });
  }

  stage = "remove and undo";
  await page.goto("/applications", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Remove Backend Developer from My jobs" }).click();
  await expect(page.getByText("Removed from My jobs.")).toBeVisible(); await expect.poll(async () => (await own()).length).toBe(0);
  assert.equal((await db.query("select 1 from public.job_postings where id = $1", [job.id])).rowCount, 0, "the job is really gone");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(async () => (await own())[0]?.id).toBe(job.id);
  const back = (await own())[0]; assert.deepEqual([back.title, back.apply_email, back.description], [job.title, job.apply_email, job.description]);

  stage = "the same job again, and a scam";
  await open(); await box.fill(advert.replace("Junior Backend", "Backend") + "\nPay 25$ registration fee to apply."); await readIt.click();
  await expect(page.getByText("You already have this job")).toBeVisible({ timeout: 40000 }); await expect(page.getByText("Be careful with this one")).toBeVisible();
  await look("7-notes");

  stage = "a screenshot";
  const poster = await context.newPage();
  await poster.setViewportSize({ width: 800, height: 520 });
  await poster.setContent('<body style="margin:0;padding:40px;font:28px Arial;background:#fff;color:#111"><h1>We are hiring!</h1><p>Title: Data Analyst</p><p>Company: Zeytouna Foods</p><p>Place: Zahle</p><p>Excel, Power BI and SQL. Full-time.</p><p>Send your CV to hr@zeytouna.example</p></body>');
  const picture = await poster.screenshot(); await poster.close();
  await open();
  await page.locator('input[type="file"]').setInputFiles({ name: "poster.png", mimeType: "image/png", buffer: picture });
  await expect(page.getByRole("heading", { name: "Is this right?" })).toBeVisible({ timeout: 70000 });
  await expect(field("Job title")).toHaveValue("Data Analyst"); await expect(field("Company")).toHaveValue("Zeytouna Foods"); await expect(field("Where to apply")).toHaveValue("hr@zeytouna.example");
  await expect(page.getByText("Read from a picture")).toBeVisible();
  await page.getByRole("button", { name: "Save to My jobs" }).click(); await expect(page).toHaveURL(/\/applications\/own-/, { timeout: 30000 });

  stage = "typing it, with almost nothing known";
  await open(); await page.getByRole("button", { name: "I’ll type it myself" }).click();
  await field("Job title").fill("QA Tester"); await field("Company").fill("Datum Studio");
  await page.getByRole("button", { name: "Save to My jobs" }).click(); await expect(page).toHaveURL(/\/applications\/own-/, { timeout: 30000 });
  await expect(page.getByText("Datum Studio · Place not given · Added by you")).toBeVisible();
  assert.equal((await own()).length, 3);

  stage = "the list, results and search";
  await page.goto("/applications", { waitUntil: "networkidle" }); await expect(page.locator(".tracker-row")).toHaveCount(3); await look("8-list");
  await page.goto("/applications/results"); await expect(page.getByRole("heading", { name: "Applications", level: 1 })).toBeVisible();
  const found = await page.evaluate(() => fetch("/api/v1/jobs?search=Zeytouna").then(answer => answer.json())); assert.equal(found.total, 0, "an own job is not in the job search");
  await page.goto("/cv-analysis"); await expect(page.getByText("Added by you").first()).toBeVisible();
  await page.goto("/applications/add?edit=own-" + "0".repeat(24)); await expect(page).toHaveURL(/\/applications$/);

  stage = "a visitor";
  const visitor = await browser.newContext({ baseURL }), other = await visitor.newPage();
  await other.goto("/applications/add"); await expect(other).toHaveURL(/\/login/); await visitor.close();
  assert.deepEqual(errors.filter(text => !/422/.test(text)), []);
  console.log("PASS: a job from text, a link, a screenshot or typing; checked, saved, written for, edited, removed and put back; private; dark and light, 1280 and 390");
} catch (error) {
  console.error(`FAIL during: ${stage}\n${error.stack}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  await db.query("delete from auth.users where id = $1", [user.id]).then(() => console.log("Temporary student removed."), () => {});
  await db.end().catch(() => {});
}
