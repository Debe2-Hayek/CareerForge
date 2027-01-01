// Focused browser check of live listings on /jobs against the development
// server and database. Creates one temporary confirmed identity (no mail),
// and deletes it afterwards. Requires imported live listings. Never run against production.
import { choose as pick } from "./choose.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import nextEnv from "@next/env";
import { liveDb } from "./live-db.mjs";
import { chromium } from "@playwright/test";
import { expect } from "./live-expect.mjs";

nextEnv.loadEnvConfig(process.cwd());
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
const user = { id: randomUUID(), password: `Test-${randomUUID()}!` };
user.email = `${user.id}@careerforge.invalid`;
const db = liveDb({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 15000, statement_timeout: 15000 });
let browser, stage = "setup";
try {
  await db.connect();
  // Count what the app shows: current listings (fetched within 7 days, not expired), each job once.
  const shown = "is_active and duplicate_of is null and (source = 'fictional' or (fetched_at > now() - interval '7 days' and (expires_at is null or expires_at > now())))";
  const count = async (where = "true", values = []) => (await db.query(`select count(*)::int n from public.job_postings where ${shown} and ${where}`, values)).rows[0].n;
  const comma = number => number.toLocaleString("en");
  // Jobs in Europe that need a visa are shown only to someone who asks for them.
  const home = "region is distinct from 'abroad'", live = await count(`source <> 'fictional' and ${home}`);
  assert.ok(live > 0, "run `npm run jobs:ingest` first");
  await db.query(`insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current, phone_change, phone_change_token, reauthentication_token)
    values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, extensions.crypt($3, extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '', '', '', '', '')`, [user.id, user.email, user.password]);
  await db.query(`insert into auth.identities (id, provider_id, user_id, identity_data, provider, created_at, updated_at) values ($1, $2::text, $2::uuid, $3, 'email', now(), now())`,
    [randomUUID(), user.id, JSON.stringify({ sub: user.id, email: user.email, email_verified: true })]);
  await db.query("update public.profiles set full_name='Live Jobs Tester', self_reported_skills=$2 where id=$1", [user.id, ["Python", "SQL", "React", "Git"]]);

  browser = await chromium.launch({ channel: process.platform === "win32" ? "msedge" : "chromium", headless: true });
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(`console: ${message.text().slice(0, 4000)} @ ${page.url()}`); });
  stage = "login";
  await page.goto("/login");
  await page.getByLabel("Email address").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(`${baseURL}/account`, { timeout: 20000 });

  const heading = page.locator(".results-heading > span").first();
  const total = async number => expect(heading).toHaveText(new RegExp(`^${comma(number)} opportunit(y|ies)( ·|$)`), { timeout: 20000 });
  const choose = (label, value) => pick(page.getByLabel(label, { exact: true }), value);
  const clear = () => page.getByRole("button", { name: "Clear filters" }).click();

  stage = "catalog counts and paging";
  await page.goto("/jobs");
  await expect(page.locator(".page-heading p")).toContainText(`${comma(live)} real openings today`);
  await expect(page.locator(".job-card")).toHaveCount(24);
  await total(live + 6);
  await page.getByRole("button", { name: "Show more" }).click();
  await expect(page.locator(".job-card")).toHaveCount(Math.min(48, live + 6));
  const titles = await page.locator(".job-card").evaluateAll(cards => cards.map(card => card.querySelector(".job-title").textContent + card.querySelector(".job-company").textContent + card.querySelector(".job-location").textContent));
  assert.ok(new Set(titles).size >= titles.length - 1, "paging shows new jobs");

  stage = "filters";
  for (const [region, label] of [["lebanon", "Lebanon"], ["mena", "Middle East & North Africa"], ["worldwide", "Worldwide remote"], ["abroad", "Abroad"]]) {
    await choose("Region", region);
    await total(await count("region = $1", [region]));
    await expect(page.locator(".job-card").first().locator(".tag", { hasText: label })).toBeVisible();
  }
  await clear();
  for (const [field, label] of [["ai", "AI & machine learning"], ["security", "Cyber security"], ["software", "Web & software"]]) {
    await choose("Field of work", field);
    await total(await count(`field = $1 and ${home}`, [field]));
    await expect(page.locator(".job-card").first().locator(".tag").first()).toContainText(label);
  }
  await clear();
  for (const [level, label] of [["entry", "Entry level"], ["senior", "Senior"]]) {
    await choose("Experience level", level);
    await total(await count(`experience_level = $1 and ${home}`, [level]));
    await expect(page.locator(".job-card").first().locator(".tag", { hasText: label })).toBeVisible();
  }
  assert.equal(await count("source <> 'fictional' and title ~* '\\m(senior|sr|principal|director|head of)\\M' and experience_level in ('entry','internship')"), 0, "no senior-titled listing stored as entry level");
  await clear();
  await choose("Region", "lebanon");
  await choose("Listing type", "demo");
  await expect(page.locator(".empty-state")).toContainText("No opportunities found");
  await clear();
  await total(live + 6);
  await choose("Listing type", "live");
  await total(live);
  await expect(page.locator(".job-card small", { hasText: "Fictional company" })).toHaveCount(0);

  stage = "only computer science jobs, and where to find more in Lebanon";
  assert.equal(await count("source <> 'fictional' and title ~* '\\m(nurse|accountant|recruiter|graphic designer|sales manager|AI trainer)\\M'"), 0, "no other professions");
  assert.deepEqual((await db.query(`select distinct field from public.job_postings where source <> 'fictional' and ${shown} and field <> all($1)`, [["software", "ai", "data", "cloud", "security", "it", "testing", "design", "product"]])).rows, []);
  await expect(page.getByRole("region", { name: "More tech jobs in Lebanon" }).getByRole("link", { name: /DeveLeb/ })).toHaveAttribute("href", "https://develeb.org/jobs");

  stage = "search";
  await page.getByLabel("Search opportunities").fill("testers");
  await expect(page.locator(".job-card").first().locator(".job-title")).toContainText(/test|qa|quality/i, { timeout: 20000 });
  await clear();
  await page.goto("/jobs?q=React");
  await expect(page.getByLabel("Search opportunities")).toHaveValue("React");
  await expect(heading).not.toHaveText(new RegExp(`^${comma(live + 6)} `));

  stage = "matching and preferences";
  await page.goto("/jobs");
  await expect(page.locator(".job-card").first().locator(".job-fit")).toContainText(/Strong|Good/);
  await page.getByText("What are you looking for?").click();
  await page.getByRole("checkbox", { name: "Cyber security" }).check({ timeout: 5000 });
  await page.getByRole("button", { name: "Save choices" }).click();
  await expect(page.getByText("Saved. The list is sorted for you.")).toBeVisible();
  assert.deepEqual((await db.query("select fields from public.job_preferences where user_id = $1", [user.id])).rows[0]?.fields, ["security"]);
  await expect.poll(() => page.locator(".job-card").evaluateAll(cards => cards.slice(0, 5).filter(card => /Cyber security/.test(card.querySelector(".tag")?.textContent ?? "")).length), { timeout: 20000 }).toBeGreaterThan(2);
  await page.reload();
  await expect(page.getByText("1 choice saved")).toBeVisible();

  stage = "live dialog attribution and apply link";
  await choose("Region", "worldwide");
  await total(await count("region = 'worldwide'"));
  const card = page.locator(".job-card").filter({ hasText: "via Himalayas" }).first();
  await expect(card.locator(".job-company small")).toHaveText("Live listing · via Himalayas");
  await card.locator("button.job-title").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator(".eyebrow")).toHaveText("Live listing · via Himalayas");
  const apply = dialog.getByRole("link", { name: /^Apply on Himalayas/ });
  const title = await dialog.locator("h2").textContent();
  const row = (await db.query("select apply_url, source_url from public.job_postings where source='himalayas' and title=$1 limit 1", [title])).rows[0];
  await expect(apply).toHaveAttribute("href", row.apply_url);
  await expect(apply).toHaveAttribute("rel", "noopener noreferrer");
  await expect(dialog.getByRole("link", { name: /^Himalayas/ })).toHaveAttribute("href", row.source_url);
  await expect(dialog).not.toContainText("No live vacancy");

  stage = "save live listing to tracker";
  await dialog.getByRole("button", { name: "Save opportunity" }).click();
  await expect(page.getByRole("region", { name: /Notifications/ })).toContainText("saved to your account tracker");
  await page.keyboard.press("Escape");
  await page.goto("/applications");
  await expect(page.locator(".tracker-row")).toHaveCount(1);
  await expect(page.locator(".tracker-row")).not.toContainText("No longer active");

  stage = "layout";
  await mkdir("test-results", { recursive: true });
  await page.goto("/jobs");
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.locator(".job-card").first()).toBeVisible({ timeout: 20000 });
    await expect(page.getByLabel("Experience level", { exact: true })).toBeVisible();
    // The layout needs a moment after a resize; a real overflow is still there three seconds later.
    const fits = await page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth, null, { timeout: 3000 }).then(() => true, () => false);
    const wide = await page.evaluate(() => {
      // Things inside a row that scrolls or clips by itself never widen the page.
      const held = el => { for (let box = el.parentElement; box && box !== document.body; box = box.parentElement) if (getComputedStyle(box).overflowX !== "visible") return true; return false; };
      return [`page ${document.documentElement.scrollWidth}`, ...[...document.querySelectorAll("body *")].filter(el => el.getBoundingClientRect().right > innerWidth + 0.5 && !held(el)).slice(0, 5).map(el => `${el.tagName}.${el.className} ${Math.round(el.getBoundingClientRect().right)}`)];
    });
    assert.equal(fits, true, `no horizontal overflow at ${width}px: ${wide.join(" | ")}`);
    await page.screenshot({ path: `test-results/live-jobs-${width}.png`, fullPage: false, animations: "disabled", caret: "initial" });
  }

  stage = "guest view";
  const visitor = await browser.newContext({ baseURL });
  const open = await visitor.newPage();
  open.on("pageerror", error => errors.push(`guest: ${error.message}`));
  await open.goto("/jobs");
  await expect(open.locator(".job-card")).toHaveCount(24);
  await expect(open.getByRole("link", { name: "Create an account" })).toBeVisible();
  await expect(open.locator(".job-fit")).toHaveCount(0);
  await open.locator(".job-card.is-live button.job-title").first().click();
  await expect(open.getByRole("dialog").getByRole("link", { name: /^Apply on/ })).toBeVisible();
  await expect(open.getByRole("dialog").getByRole("link", { name: "Sign in to save" })).toBeVisible();
  assert.equal((await visitor.request.put("/api/v1/jobs/preferences", { data: {}, headers: { Origin: baseURL } })).status(), 401);
  if (errors.length) { for (const error of errors) console.error(error); throw new Error(`${errors.length} browser error(s) logged`); }
  console.log(`PASS: ${live} live listings, counts/paging, every filter, search, matching, preferences, guest view, attribution, unchanged apply links, tracker save, 320/768/1440 layouts`);
} catch (error) {
  console.error("Live jobs UI verification failed at", stage, ":", error.message?.split("\n").slice(0, 6).join("\n"));
  process.exitCode = 1;
} finally {
  await db.query("delete from auth.users where id=$1", [user.id]).then(() => console.log("Temporary test account removed.")).catch(() => { console.error("Cleanup failed for", user.email); process.exitCode = 1; });
  await db.end().catch(() => {});
  await browser?.close();
}
