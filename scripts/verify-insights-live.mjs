// Live check of Application insights on DEVELOPMENT only, with a temporary student who is deleted at the end.
//   PLAYWRIGHT_BASE_URL=http://localhost:3000 EXPECTED_SUPABASE_PROJECT_REF=<dev ref> node --env-file=.env scripts/verify-insights-live.mjs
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
const shots = "test-results/insights-live";
const user = { id: randomUUID(), password: `Test-${randomUUID()}!` };
user.email = `${user.id}@careerforge.invalid`;
const db = liveDb({ connectionString: connection, connectionTimeoutMillis: 15000, statement_timeout: 15000 });
const axe = readFileSync("node_modules/axe-core/axe.min.js", "utf8");
let browser, stage = "setup";
const ago = n => new Date(Date.now() - n * 86_400_000).toISOString();

/** Moves a job through the tracker as the database does it, then sets the moments, which only this admin connection can. */
async function track(jobId, changes) {
  for (const [status, days] of changes) {
    if (status === "Saved") await db.query("insert into public.saved_jobs (user_id, job_id) values ($1, $2)", [user.id, jobId]);
    else await db.query("update public.saved_jobs set status = $3 where user_id = $1 and job_id = $2", [user.id, jobId, status]);
    await db.query("update public.application_events set created_at = $2 where id = (select max(id) from public.application_events where user_id = $1)", [user.id, ago(days)]);
  }
}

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
  await db.query("insert into public.profile_languages (user_id, language, level) values ($1, 'English', 'C1')", [user.id]);
  browser = await chromium.launch({ channel: process.platform === "win32" ? "msedge" : "chromium", headless: true });
  await mkdir(shots, { recursive: true });
  const context = await browser.newContext({ baseURL, viewport: { width: 1280, height: 900 }, colorScheme: "dark", reducedMotion: "reduce" });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/login");
  await page.getByLabel("Email address").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/account$/, { timeout: 30000 });

  stage = "a new student gets a next step, not empty charts";
  await page.goto("/application-insights");
  await expect(page).toHaveURL(/\/applications\/results$/);
  await expect(page.getByRole("heading", { level: 1, name: "Applications" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Find a job to apply for" })).toBeVisible();
  assert.equal(await page.getByRole("heading", { name: "Where they stop" }).count(), 0);
  await page.screenshot({ path: `${shots}/empty.png` });

  stage = "a search with fifteen real jobs and one practice job";
  const pick = async (mode, n) => (await db.query(`select id, title from public.job_postings where is_active and not is_fictional and duplicate_of is null and field = 'software' and cardinality(skills) >= 2 and fetched_at > now() - interval '5 days' and work_mode <> 'Not specified' and (work_mode = 'Remote') = $1 order by id limit $2`, [mode, n])).rows;
  const remote = await pick(true, 8), local = await pick(false, 7);
  assert.deepEqual([remote.length, local.length], [8, 7], "enough current jobs on development");
  await track(remote[0].id, [["Saved", 50], ["Applied", 48], ["Interview", 40], ["Offer", 30]]);
  for (const [i, job] of remote.slice(1, 5).entries()) await track(job.id, [["Saved", 45], ["Applied", 40 - i], ["Interview", 30 - i]]);
  await track(remote[5].id, [["Saved", 30], ["Applied", 29]]);
  await track(remote[6].id, [["Saved", 4], ["Applied", 3]]);
  await track(remote[7].id, [["Saved", 2]]);
  for (const job of local.slice(0, 5)) await track(job.id, [["Saved", 40], ["Applied", 38], ["Rejected", 33]]);
  await track(local[5].id, [["Saved", 25], ["Applied", 20]]);
  await track(local[6].id, [["Saved", 40], ["Applied", 38], ["Rejected", 36]]);
  await db.query("delete from public.saved_jobs where user_id = $1 and job_id = $2", [user.id, local[6].id]);
  await track((await db.query("select id from public.job_postings where is_fictional and is_active order by id limit 1")).rows[0].id, [["Saved", 3], ["Applied", 2]]);
  await page.reload();
  await expect(page.getByRole("heading", { name: "11 of 13 employers replied." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Where they stop" })).toBeHidden();
  await page.screenshot({ path: `${shots}/first-look.png` });
  const details = () => page.locator("summary", { hasText: "Show details" }).click();
  await details();
  const tile = async name => (await page.locator("dl > div", { hasText: name }).innerText()).replace(/\s+/g, " ");
  assert.match(await tile("Got an interview"), /5 of 13/); assert.match(await tile("Waiting now"), /3$/);
  await expect(page.getByText("A clear difference: unlikely to be chance.").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Follow up with 2 employers" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Practice\s*1$/ })).toBeVisible();
  assert.equal(await page.getByText("English", { exact: true }).count(), 0, "a language on the profile is not a gap");

  stage = "pictures, contrast and width";
  for (const theme of ["dark", "light"]) for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(value => { document.documentElement.dataset.theme = value; }, theme);
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "no sideways scrolling");
    if (width === 1280) { await page.evaluate(axe); assert.deepEqual(await page.evaluate(() => window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] }).then(result => result.violations.map(item => `${item.id} ${item.nodes[0].target}`))), []); }
    await page.screenshot({ path: `${shots}/${theme}-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1280, height: 900 });

  stage = "correct the days of one application";
  await page.getByText("Follow-up message").first().click();
  await expect(page.locator("pre", { hasText: remote[5].title }).or(page.locator("pre", { hasText: local[5].title })).first()).toBeVisible();
  await page.getByRole("button", { name: "Show all 14" }).click();
  // Another real job may contain the same words ("Senior Product Engineer"), so the whole name must match.
  const row = page.getByRole("listitem").filter({ has: page.getByRole("button", { name: `Correct for ${local[0].title}`, exact: true }).or(page.getByRole("button", { name: `Close for ${local[0].title}`, exact: true })) }).first();
  await row.getByRole("button", { name: /^Correct for/ }).click();
  await row.getByLabel("Applied").fill(ago(10).slice(0, 10));
  await row.getByLabel("Said no").fill(ago(12).slice(0, 10));
  await row.getByRole("button", { name: "Save days" }).click();
  await expect(row.getByRole("alert")).toContainText("on or after the one before it");
  await row.getByLabel("Applied").fill(ago(60).slice(0, 10));
  await row.getByRole("button", { name: "Save days" }).click();
  await expect(row.getByLabel("Said no")).toHaveCount(0, { timeout: 15000 });
  const stored = (await db.query("select happened_on::text d from public.application_events where user_id = $1 and happened_on is not null order by id", [user.id])).rows.map(item => item.d);
  assert.deepEqual(stored, [ago(60).slice(0, 10), ago(12).slice(0, 10)]);

  stage = "leave out the one that was removed";
  await page.getByRole("button", { name: /^Leave out/ }).click();
  await expect(page.getByRole("heading", { name: "10 of 12 employers replied." })).toBeVisible({ timeout: 15000 });

  stage = "how I applied: asked here, answered with one press, compared";
  const ask = page.getByRole("region", { name: "How did you apply?" });
  await expect(ask).toContainText("13 jobs to go");
  const question = ask.getByRole("group").first(), asked = await question.getAttribute("aria-label");
  await question.getByRole("button", { name: "My university" }).click();
  await expect(ask).toContainText("12 jobs to go", { timeout: 15000 });
  assert.equal((await db.query("select channel from public.application_channels where user_id = $1", [user.id])).rows[0].channel, "university", asked);
  const say = (jobs, channel) => db.query("insert into public.application_channels (user_id, job_id, channel) select $1, unnest($2::text[]), $3 on conflict (user_id, job_id) do update set channel = excluded.channel", [user.id, jobs.map(item => item.id), channel]);
  await say(remote.slice(0, 5), "person"); await say([...remote.slice(5, 7), ...local.slice(0, 6)], "board");
  await page.reload();
  await expect(ask).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Follow up with 2 employers" })).toBeVisible();
  await details();
  await expect(page.getByRole("heading", { name: "Keep going through people" })).toBeVisible();
  const card = page.locator("div", { has: page.getByRole("heading", { level: 3, name: "How you applied" }) }).last();
  await expect(card).toContainText("Through someone"); await expect(card).toContainText("5 of 5"); await expect(card).toContainText("0 of 7"); await expect(card).toContainText("A clear difference");
  await card.scrollIntoViewIfNeeded(); await page.screenshot({ path: `${shots}/how-compared.png` });

  stage = "this week, above my jobs";
  await track(remote[7].id, [["Applied", 0]]);
  await page.goto("/applications");
  const week = page.getByRole("region", { name: "This week" });
  await expect(week).toContainText("You sent ");
  await week.getByText("Keep going through people").click();
  await expect(week).toContainText("5 of 5 led to an interview");
  for (const theme of ["dark", "light"]) for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(value => { document.documentElement.dataset.theme = value; }, theme);
    await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "no sideways scrolling");
    await page.screenshot({ path: `${shots}/week-${theme}-${width}.png` });
  }

  stage = "the page of one job asks once";
  await page.goto(`/applications/${encodeURIComponent(remote[7].id)}`);
  await expect(page.getByRole("heading", { name: "How did you apply?" })).toBeVisible();
  for (const theme of ["dark", "light"]) for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(value => { document.documentElement.dataset.theme = value; }, theme);
    await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "no sideways scrolling");
    if (width === 1280) { await page.evaluate(axe); assert.deepEqual(await page.evaluate(() => window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] }).then(result => result.violations.map(item => `${item.id} ${item.nodes[0].target}`))), []); }
    await page.getByRole("heading", { name: "How did you apply?" }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${shots}/ask-${theme}-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole("button", { name: "Email or WhatsApp" }).click();
  await expect(page.getByText("How you applied: Email or WhatsApp")).toBeVisible({ timeout: 15000 });
  await page.getByRole("button", { name: /^Change how you applied/ }).click();
  await page.getByRole("button", { name: "A recruiter" }).click();
  await expect(page.getByText("How you applied: A recruiter")).toBeVisible({ timeout: 15000 });
  await page.reload();
  await expect(page.getByText("How you applied: A recruiter")).toBeVisible();
  await page.goto("/applications/results");

  stage = "practice stays separate, and the tracker links here";
  await page.getByRole("button", { name: /^Practice/ }).click();
  await expect(page.getByText("never mixed with your real results")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Too early to tell." })).toBeVisible();
  await page.goto("/applications");
  await page.getByRole("link", { name: "My results" }).click();
  await expect(page).toHaveURL(/\/applications\/results$/);
  assert.deepEqual(errors, []);
  console.log("PASS: Application insights: empty page, counts, chance test, follow-up, corrected days, leaving out, how you applied, this week, practice apart, contrast, 390/1280 in both themes");
} catch (error) {
  console.error(`FAIL during: ${stage}\n${error.stack}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  await db.query("delete from auth.users where id = $1", [user.id]).then(() => console.log("Temporary student removed."), () => {});
  await db.end().catch(() => {});
}
