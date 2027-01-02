// Live check of the Applications area on DEVELOPMENT only, with a temporary student who is deleted at the end:
// every state a job can be in, its one button, the page of one job and both views, in dark and light at 1280 and 390.
//   PLAYWRIGHT_BASE_URL=http://localhost:3000 EXPECTED_SUPABASE_PROJECT_REF=<dev ref> node --env-file=.env scripts/verify-applications-live.mjs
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
const shots = "test-results/applications-live";
const user = { id: randomUUID(), password: `Test-${randomUUID()}!` };
user.email = `${user.id}@careerforge.invalid`;
const db = liveDb({ connectionString: connection, connectionTimeoutMillis: 15000, statement_timeout: 15000 });
const axe = readFileSync("node_modules/axe-core/axe.min.js", "utf8");
let browser, stage = "setup";
const ago = n => new Date(Date.now() - n * 86_400_000).toISOString();

async function track(jobId, changes) {
  for (const [status, days] of changes) {
    if (status === "Saved") await db.query("insert into public.saved_jobs (user_id, job_id) values ($1, $2)", [user.id, jobId]);
    else await db.query("update public.saved_jobs set status = $3 where user_id = $1 and job_id = $2", [user.id, jobId, status]);
    await db.query("update public.application_events set created_at = $2 where id = (select max(id) from public.application_events where user_id = $1)", [user.id, ago(days)]);
  }
}
/** Something CareerForge wrote, as the agent saves it. */
async function write(job, status, over = {}) {
  const words = "I built two REST endpoints in Python for the payments team at Areeba. I would like to do the same for you.";
  const state = { job: { id: job.id, title: job.title.slice(0, 200), company: job.company.slice(0, 200), demo: false, applyUrl: job.apply_url }, next: "end", match: { score: 62, label: "Good match", matched: ["Python"], missing: ["Docker"] }, stopped: null,
    facts: [{ id: "f1", kind: "experience", text: "Backend Intern at Areeba. Built two REST endpoints in Python for the payments team." }], requirements: [{ text: "Backend work in Python", quote: "Python", need: "must", facts: ["f1"], learn: null }, { text: "Docker in daily work", quote: "Docker", need: "nice", facts: [], learn: null }],
    draft: null, tailored: null, issues: [], revisions: 0, reviews: 1, log: [{ node: "eligibility", note: "Open and a fair match." }, { node: "finish", note: "Ready." }], removed: 0, test: false,
    result: { headline: "Aspiring backend developer", summary: "Student who builds REST endpoints in Python.", highlights: [], skills: ["Python", "Git"], letter: words, edited: false }, ...over };
  await db.query("insert into public.application_packages (user_id, job_id, status, state) values ($1, $2, $3, $4)", [user.id, job.id, status, JSON.stringify(state)]);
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
  const jobs = (await db.query(`select id, title, company, apply_url from public.job_postings where is_active and not is_fictional and duplicate_of is null and apply_url is not null and cardinality(skills) >= 2 and fetched_at > now() - interval '5 days'
    and (expires_at is null or expires_at > now() + interval '20 days') and length(title) < 60 order by id limit 12`)).rows;
  assert.equal(jobs.length, 12, "enough current jobs on development");
  const [fresh, review, approved, stopped, running, silent, waiting, interview, offer, refused, lost, unsaved] = jobs;
  await track(fresh.id, [["Saved", 2]]);
  await track(review.id, [["Saved", 1]]); await write(review, "review");
  await track(approved.id, [["Saved", 1]]); await write(approved, "approved");
  await track(stopped.id, [["Saved", 1]]); await write(stopped, "stopped", { result: null, stopped: { code: "low_match", text: "Your profile covers 20% of this job, which is under the 35% you set." } });
  await track(running.id, [["Saved", 1]]); await write(running, "running", { result: null, next: "write" });
  await track(silent.id, [["Saved", 25], ["Applied", 20]]); await write(silent, "approved");
  await track(waiting.id, [["Saved", 5], ["Applied", 4]]);
  await track(interview.id, [["Saved", 12], ["Applied", 10], ["Interview", 2]]); await write(interview, "approved");
  await track(offer.id, [["Saved", 30], ["Applied", 28], ["Interview", 15], ["Offer", 1]]);
  await track(refused.id, [["Saved", 30], ["Applied", 28], ["Rejected", 9]]);
  await write(lost, "declined"); // written earlier, no longer in the list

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
  const status = async id => (await db.query("select status from public.saved_jobs where user_id = $1 and job_id = $2", [user.id, id])).rows[0]?.status;
  const next = name => page.getByRole("region", { name });
  const row = job => page.locator(".tracker-row").filter({ has: page.locator(`a[href="/applications/${job.id}"]`) });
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

  stage = "my jobs: each job once, under what it needs, with one button";
  await page.goto("/applications");
  await expect(page.getByText("7 jobs need you now. 1 is waiting for an answer.")).toBeVisible();
  for (const [job, label] of [[fresh, "Write my application"], [review, "Read and approve"], [approved, "Send it"], [stopped, "See why it stopped"], [running, "Continue"], [silent, "Copy follow-up"], [interview, "Get ready"], [offer, "What to check"]]) await expect(row(job).locator(".button")).toContainText(label);
  for (const job of [waiting]) await expect(row(job).locator(".button")).toHaveCount(0);
  await expect(page.locator(".tracker-row").first()).toContainText(offer.title); // an offer comes before everything
  await expect(row(refused)).toHaveCount(0);
  await look("my-jobs");
  await page.getByRole("button", { name: "Finished 2" }).click();
  await expect(row(refused)).toContainText("They said no");
  await expect(page.getByRole("link", { name: lost.title, exact: true })).toBeVisible();
  await page.getByRole("group", { name: "Show" }).getByRole("button", { name: "Applied 2" }).click();
  await expect(page.locator(".tracker-row")).toHaveCount(2);
  await page.getByRole("group", { name: "Show" }).getByRole("button", { name: /^All/ }).click();
  await row(silent).getByRole("button", { name: /^Copy follow-up/ }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain("I am still very interested");

  await expect(page.locator(".tracker-row .button.primary")).toHaveCount(1); // one bright button

  stage = "the page of one job says what comes next";
  await row(fresh).getByRole("link", { name: fresh.title, exact: true }).click();
  await expect(next("Write my application")).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole("button", { name: "Start writing" })).toBeEnabled();
  await expect(page.locator("nav a[href='/applications'][aria-current=page]").first()).toBeVisible();
  await look("job-start");
  await page.goto(`/applications/${stopped.id}`);
  await expect(next("This job asks for more than you show")).toContainText("under the 35% you set");
  await page.goto(`/applications/${running.id}`);
  await expect(next("Continue where it stopped").getByRole("button", { name: "Continue" })).toBeVisible();
  await page.goto(`/applications/${review.id}`);
  await expect(next(/^Read your application/).getByRole("button", { name: "Approve" })).toBeVisible();

  stage = "a real job: open the page, apply there, come back and say so";
  await page.goto(`/applications/${approved.id}`);
  await expect(next("Send it yourself").getByRole("link", { name: /^Open the job page/ })).toHaveAttribute("href", approved.apply_url);
  await look("job-send");
  await next("Send it yourself").getByRole("button", { name: "I applied" }).click();
  await expect(next("Now you wait")).toContainText("Follow up in 14 days", { timeout: 20000 });
  assert.equal(await status(approved.id), "Applied");
  await expect(page.getByText("Your CV and letter for this job")).toBeVisible();
  await look("job-wait");

  stage = "the answer moves it on";
  await page.goto(`/applications/${silent.id}`);
  await expect(next("Send one short follow-up").getByRole("button", { name: "Copy follow-up" })).toBeVisible();
  await page.getByRole("button", { name: "I got an interview" }).click();
  await expect(next("Get ready for the interview")).toContainText("Talk about: Backend Intern at Areeba", { timeout: 20000 });
  assert.equal(await status(silent.id), "Interview");
  await look("job-interview");
  await page.getByRole("button", { name: "I got an offer" }).click();
  await expect(next("You got an offer")).toBeVisible({ timeout: 20000 });
  await choose(page.getByLabel(/^Status for/), "Rejected");
  await expect(next("They said no").getByRole("link", { name: "Find similar jobs" })).toBeVisible({ timeout: 20000 });
  assert.equal(await status(silent.id), "Rejected");

  stage = "a job that was never saved can be marked as applied";
  await page.goto(`/applications/${unsaved.id}`);
  assert.equal(await status(unsaved.id), undefined, "looking saves nothing");
  await page.getByRole("button", { name: "I already applied" }).click();
  await expect(next("Now you wait")).toBeVisible({ timeout: 20000 });
  assert.equal(await status(unsaved.id), "Applied");

  stage = "unknown addresses and strangers";
  await page.goto("/applications/no-such-job");
  await expect(page.getByRole("heading", { name: "This job is not here any more." })).toBeVisible();
  const visitor = await (await browser.newContext({ baseURL })).newPage();
  await visitor.goto(`/applications/${review.id}`);
  await expect(visitor).toHaveURL(/\/login/);

  stage = "my results: one sentence and one piece of advice first";
  await page.goto("/applications/results");
  await expect(page.getByText("In numbers")).toBeHidden();
  await look("results");
  await page.getByText("Show details").click();
  await expect(page.getByRole("heading", { name: "Every application" })).toBeVisible();
  await look("results-details");
  assert.deepEqual(errors, []);
  console.log("PASS: Applications: every state and its one button, the page of one job, applied, answers, unsaved job, unknown job, guest, results, contrast and width in both themes");
} catch (error) {
  console.error(`FAIL during: ${stage}\n${error.stack}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  await db.query("delete from auth.users where id = $1", [user.id]).then(() => console.log("Temporary student removed."), () => {});
  await db.end().catch(() => {});
}
