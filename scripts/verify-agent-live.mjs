// Live check of the Application agent on DEVELOPMENT only, with a temporary student who is deleted at the end.
//   PLAYWRIGHT_BASE_URL=http://localhost:3100 EXPECTED_SUPABASE_PROJECT_REF=<dev ref> node --env-file=.env scripts/verify-agent-live.mjs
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
const shots = "test-results/agent-live";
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

  const jobs = (await db.query(`select id, title, company, is_fictional from public.job_postings where is_active and is_fictional and skills && array['Python','SQL'] order by id limit 2`)).rows;
  assert.ok(jobs.length === 2, "two demo jobs asking for Python or SQL");
  const [job, other] = jobs;
  await db.query(`insert into public.experience_records (user_id, request_id, company, role, start_date, end_date, is_current, description) values ($1, gen_random_uuid(), 'Areeba', 'Backend Intern', '2024-06-01', '2024-08-31', false, 'Built two REST endpoints in Python for the payments team and wrote unit tests.')`, [user.id]);
  const cvData = { name: "Rana Haddad", role: "Computer science student", summary: "Student who likes clear code.", email: user.email, phone: "70 123 456", location: "Beirut", skills: ["Figma", "Photoshop", "SQL", "Python", "Git", "JavaScript", "HTML", "CSS"], languages: ["Arabic", "English"],
    experience: [{ company: "Areeba", title: "Backend Intern", period: "Jun 2024 - Aug 2024", bullets: ["Built two REST endpoints in Python for the payments team.", "Wrote unit tests for the endpoints."] }],
    education: [{ school: "Lebanese University", degree: "BS Computer Science", period: "2021 - 2025" }], projects: [{ name: "Recipe page", description: "Built a page with HTML and CSS." }, { name: "Library app", description: "Built an app in Python and SQL that lends books." }] };
  const siteSlug = `agent-${user.id.slice(0, 8)}`;
  await db.query("insert into public.portfolio_sites (user_id, draft, slug, published, is_public, published_at) values ($1, $2, $3, '{}', true, now())", [user.id, JSON.stringify({ notes: "", data: cvData, theme: "indigo", custom: null, mode: "light", photo: null, cvPhoto: false, cvStyle: "bullet" }), siteSlug]);
  const profile = async () => JSON.stringify([(await db.query("select * from public.profiles where id = $1", [user.id])).rows, (await db.query("select * from public.experience_records where user_id = $1", [user.id])).rows, (await db.query("select draft from public.portfolio_sites where user_id = $1", [user.id])).rows]);
  const profileBefore = await profile();
  const saved = async id => (await db.query("select status, state from public.application_packages where user_id = $1 and job_id = $2", [user.id, id])).rows[0];
  const tracked = async () => (await db.query("select job_id, status from public.saved_jobs where user_id = $1", [user.id])).rows;
  const steps = async () => (await db.query("select count(*)::int n from public.ai_runs where user_id = $1 and feature = 'application_agent'", [user.id])).rows[0].n;

  stage = "with no saved job the page says what to do";
  const s = await signIn();
  await s.page.goto("/application-agent");
  await expect(s.page).toHaveURL(/\/applications$/);
  await expect(s.page.getByRole("heading", { name: "Start with one job you like" })).toBeVisible();
  await s.page.goto(`/application-agent?job=${job.id}`);
  await expect(s.page).toHaveURL(new RegExp(`/applications/${job.id}$`));

  stage = "prepare an application";
  await s.page.goto(`/applications/${job.id}`);
  await s.page.screenshot({ path: `${shots}/start.png`, fullPage: true });
  await s.page.getByRole("button", { name: "Start writing" }).click();
  const anyway = s.page.getByRole("button", { name: "Write it anyway" }), review = s.page.getByRole("region", { name: /^Read your application/ });
  const problem = s.page.locator("#main-content [role=alert]");
  await expect(anyway.or(review).or(problem).first()).toBeVisible({ timeout: 60000 });
  if (await problem.count()) throw new Error(await problem.first().innerText());
  if (await anyway.isVisible()) { console.log("Stopped at a low match first, as designed"); await anyway.click(); }
  await expect(review).toBeVisible({ timeout: 60000 });
  const fake = /test AI/i.test(await review.innerText());
  console.log(fake ? "Mode: development test AI (no credits used)" : "Mode: real AI");
  await expect(review.getByText("Your main CV stays as it is. Nothing is sent without you.")).toBeVisible();
  await s.page.getByText(/^How this was written \(/).click();
  const log = await s.page.getByRole("list", { name: "What was done" }).innerText();
  console.log(log.replace(/\n+/g, " | "));
  if (fake) assert.match(log, /sent back to the writer[\s\S]*Rewrote the draft \(revision 1 of 2\)/);
  assert.equal(/40 engineers|Google/.test(await review.innerText()), false, "the invented claim never reaches the student");
  assert.equal((await saved(job.id)).status, "review");
  assert.deepEqual(await tracked(), [{ job_id: job.id, status: "Saved" }], "a job you write for is in My jobs");
  assert.equal(await profile(), profileBefore, "the agent does not write to the profile");
  const used = await steps();

  stage = "the whole CV is fitted, and every change is shown";
  const sheet = review.getByRole("region", { name: "Your CV for this job" });
  await expect(sheet.getByText("Lebanese University")).toBeVisible({ timeout: 30000 });
  const made = (await saved(job.id)).state;
  for (const key of ["name", "email", "phone", "education", "languages"]) assert.deepEqual(made.tailored.cv[key], cvData[key] ?? made.tailored.cv[key], key);
  assert.equal(made.tailored.cv.projects[0].name, "Library app");
  assert.equal(/Kubernetes/.test(await review.innerText()), false, "an invented skill never reaches the CV");
  console.log(`Lines reworded: ${made.tailored.changes.length}, refused: ${made.tailored.refused}, requirements: ${made.requirements.length}`);
  if (fake) {
    await expect(sheet.getByText("Developed two REST endpoints in Python for the payments team.")).toBeVisible();
    await review.getByText(/^See what changed/).click();
    await review.getByLabel("Keep my own line").first().check();
    await expect(sheet.getByText("Built two REST endpoints in Python for the payments team.")).toBeVisible();
  }
  // Order of the International CV, the style an application starts with; empty parts do not exist.
  assert.deepEqual(await sheet.locator("h2:visible").allInnerTexts(), ["Summary", "Education", "Technical skills", "Experience", "Projects", "Languages"]);
  await expect(sheet.getByText(made.result.summary).first()).toBeVisible();
  const gone = made.tailored.leftOut[0];
  assert.ok(made.tailored.leftOut.includes("Photoshop"), "a skill the job does not ask for is left out");
  const skillLine = sheet.locator("section", { has: s.page.getByRole("heading", { name: "Technical skills" }) });
  await expect(skillLine).not.toContainText(gone);
  await review.getByRole("button", { name: gone }).click();
  await expect(skillLine).toContainText(gone);
  await review.getByLabel(/^Add the link to my portfolio/).check();
  await expect(sheet.getByRole("link", { name: new RegExp(`/p/${siteSlug}$`) })).toBeVisible();
  await s.page.pdf({ path: `${shots}/cv.pdf`, format: "A4", printBackground: true });
  await s.page.emulateMedia({ media: "print" });
  await expect(s.page.getByRole("heading", { name: /^Read your application/ })).toBeHidden();
  await expect(s.page.locator(".pb-cv-copy").getByText("Lebanese University")).toBeVisible();
  await s.page.emulateMedia({ media: null });
  await choose(review.getByLabel("CV style"), "modern");
  await expect(sheet.locator(".cv.modern")).toBeVisible();
  await choose(review.getByLabel("CV style"), "ats");
  await s.page.screenshot({ path: `${shots}/cv.png`, fullPage: true });
  await review.getByRole("tab", { name: /^Job needs/ }).click();
  await expect(review.getByText("Ten years on the moon")).toHaveCount(0);
  await s.page.screenshot({ path: `${shots}/asks.png`, fullPage: true });
  await review.getByRole("tab", { name: "Your CV" }).click();

  stage = "it is still there after a refresh; starting again with nothing changed uses no new AI step";
  await s.page.reload();
  await expect(review).toBeVisible({ timeout: 15000 });
  s.page.on("dialog", dialog => dialog.accept());
  await s.page.getByRole("button", { name: "Start again" }).click();
  await expect(s.page.getByRole("region", { name: "Writing your application" })).toBeVisible();
  await s.page.screenshot({ path: `${shots}/writing.png` });
  await expect(review).toBeVisible({ timeout: 60000 });
  assert.equal(await steps(), used);

  stage = "phone, light and dark";
  for (const [name, options] of [["phone", { viewport: { width: 390, height: 844 } }], ["light", {}], ["dark", {}]]) {
    const v = await signIn(options);
    if (name === "light") await v.page.evaluate(() => localStorage.setItem("careerforge-theme", "light"));
    await v.page.goto(`/applications/${job.id}`);
    await expect(v.page.getByRole("region", { name: /^Read your application/ })).toBeVisible({ timeout: 15000 });
    await v.page.waitForTimeout(800);
    await noOverflow(v.page);
    await v.page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
    await v.context.close();
  }

  stage = "edit and approve";
  if (fake) { await review.getByText(/^See what changed/).click(); await review.getByLabel("Keep my own line").first().check(); }
  await review.getByRole("button", { name: gone }).click();
  await review.getByLabel(/^Add the link to my portfolio/).check();
  await review.getByRole("tab", { name: "Letter" }).click();
  await review.getByRole("textbox", { name: "Cover letter" }).fill("I would like to help. I led the payments team at Areeba.");
  await review.getByRole("button", { name: "Approve with my edits" }).click();
  await expect(review.getByText("Check these sentences of yours")).toBeVisible({ timeout: 60000 });
  await expect(review.getByRole("alert").getByText(/I led the payments team at Areeba/).first()).toBeVisible();
  assert.equal((await saved(job.id)).status, "review", "a warning saves nothing");
  await s.page.screenshot({ path: `${shots}/warning.png`, fullPage: true });
  await review.getByRole("textbox", { name: "Cover letter" }).fill("I would like to help.");
  await review.getByRole("button", { name: "Approve with my edits" }).click();
  const approved = s.page.getByRole("region", { name: /^Your CV and letter/ });
  await expect(approved).toBeVisible({ timeout: 60000 });
  const row = await saved(job.id);
  if (fake) assert.deepEqual(row.state.tailored.own, [0]);
  assert.deepEqual(row.state.tailored.back, [gone], "the skill that was put back is saved");
  assert.match(row.state.tailored.website, new RegExp(`/p/${siteSlug}$`));
  assert.equal(row.state.tailored.proof, "", "nothing is called confirmed without a confirmed skill");
  assert.deepEqual([row.status, row.state.result.letter, row.state.result.edited], ["approved", "I would like to help.", true]);
  assert.deepEqual(await tracked(), [{ job_id: job.id, status: "Saved" }], "tracked, but not marked as applied");
  const history = s.page.locator("details", { hasText: "What happened so far" });
  await history.locator("summary").click();
  await expect(history.getByText(/added as Saved/)).toBeVisible({ timeout: 15000 });
  await s.page.screenshot({ path: `${shots}/approved.png`, fullPage: true });

  stage = "a job that does not fit: said before anything is written, with a way on";
  const misfit = [{ id: `own-${randomUUID()}` }];
  await db.query(`insert into public.job_postings (id, title, company, initials, location, work_mode, employment_type, skills, description, color, is_fictional, source, owner_id)
    values ($1, 'iOS Developer', 'Cedar Labs', 'CL', 'Beirut, Lebanon', 'On-site', 'Full-time', array['Swift','Kotlin','Recruitment','English'], 'You build our iOS app in Swift and its Android twin in Kotlin.', 'blue', false, 'own', $2)`, [misfit[0].id, user.id]);
  let seen = false;
  for (const { id } of misfit.slice(0, 4)) {
    const v = await signIn();
    await v.page.goto(`/applications/${id}`);
    await v.page.getByRole("button", { name: "Start writing" }).click();
    const title = v.page.getByRole("heading", { name: "This job is not a good fit yet" });
    await expect(title.or(v.page.getByRole("heading", { name: "This job asks for more than you show" })).or(v.page.getByRole("region", { name: /^Read your application/ })).first()).toBeVisible({ timeout: 60000 });
    if (await title.isVisible()) {
      await expect(v.page.getByText("None of your skills match what it asks for: Swift, Kotlin.").first()).toBeVisible();
      await expect(v.page.getByRole("link", { name: "Find jobs that fit me" })).toBeVisible();
      await expect(v.page.getByRole("button", { name: "Write it anyway" })).toBeVisible();
      for (const [name, width] of [["misfit", 1280], ["misfit-phone", 390]]) { await v.page.setViewportSize({ width, height: 900 }); await v.page.waitForTimeout(700); await v.page.screenshot({ path: `${shots}/${name}.png` }); await noOverflow(v.page); }
      seen = true;
    }
    await v.context.close();
    if (seen) break;
  }
  assert.ok(seen, "one practice job matches none of the skills");
  await db.query("delete from public.application_packages where user_id = $1 and job_id <> $2", [user.id, job.id]);
  await db.query("delete from public.saved_jobs where user_id = $1 and job_id <> $2", [user.id, job.id]);
  await db.query("delete from public.job_postings where id = $1 and owner_id = $2", [misfit[0].id, user.id]);

  stage = "sending needs consent, and the form never guesses sensitive answers";
  const send = s.page.getByRole("region", { name: /^Send it to/ });
  await expect(send.getByRole("button", { name: "Send application" })).toBeDisabled();
  await expect(send.getByLabel("Full name")).toHaveValue("Rana Haddad");
  await expect(send.getByLabel("Email")).toHaveValue(user.email);
  await expect(send.getByLabel(/allowed to work/)).toHaveText("Choose an answer");
  await send.getByLabel(/Allow sending to practice employers/).check();
  await send.getByRole("textbox", { name: "Where you live" }).fill("Beirut");
  await choose(send.getByLabel(/allowed to work/), "Yes");
  await send.getByLabel("When can you start?").fill("2027-03-01");
  const hours = send.getByLabel("Hours you can work each week");
  if (await hours.count()) await hours.fill("20");
  const place = send.getByLabel(/^Can you work/);
  if (await place.count()) await choose(place, "Yes");
  await s.page.screenshot({ path: `${shots}/send-form.png`, fullPage: true });
  const submissions = async () => (await db.query("select status, attempts, reference, payload from public.application_submissions where user_id = $1", [user.id])).rows;
  const inbox = async () => (await db.query("select payload from careerforge_internal.practice_inbox where user_id = $1", [user.id])).rows;

  if (fake) {
    stage = "a failed delivery is shown, keeps the answers and can be repeated";
    await s.page.route("**/api/v1/application-agent/send", route => route.continue({ headers: { ...route.request().headers(), "x-practice-employer": "down" } }));
    await send.getByRole("button", { name: "Send application" }).click();
    await expect(send.getByText("The last try was not delivered.")).toBeVisible({ timeout: 20000 });
    await expect(send.getByLabel("When can you start?")).toHaveValue("2027-03-01");
    assert.deepEqual([(await submissions())[0].status, (await inbox()).length], ["failed", 0]);
    await s.page.screenshot({ path: `${shots}/send-failed.png`, fullPage: true });
    await s.page.unroute("**/api/v1/application-agent/send");
  }

  stage = "send once, even when asked twice at the same time";
  await send.getByRole("button", { name: "Send application" }).dblclick();
  const sent = s.page.getByRole("region", { name: /received your application/ });
  await expect(sent).toBeVisible({ timeout: 20000 });
  const answers = { name: "Rana Haddad", email: user.email, location: "Beirut", permit: "Yes", start: "2027-03-01", ...(job.id === "2" ? { hours: "20" } : { onsite: "Yes" }) };
  const repeats = await Promise.all([1, 2, 3].map(() => s.context.request.post("/api/v1/application-agent/send", { headers: { Origin: baseURL }, data: { jobId: job.id, answers } })));
  for (const response of repeats) assert.equal(response.status(), 200);
  assert.deepEqual([(await submissions()).length, (await inbox()).length], [1, 1]);
  assert.match((await inbox())[0].payload.letter, /^Dear .+ hiring team,\n\nI would like to help\.\n\nKind regards,\nRana Haddad$/);
  assert.deepEqual(await tracked(), [{ job_id: job.id, status: "Applied" }]);
  assert.equal(await profile(), profileBefore, "sending does not write to the profile");
  await expect(s.page.getByRole("button", { name: "Start again" })).toHaveCount(0);
  await expect(history.getByText(/Received by the practice employer/)).toBeVisible({ timeout: 15000 });
  assert.equal((await db.query("select consent_at from public.application_settings where user_id = $1", [user.id])).rows[0].consent_at !== null, true, "the tick is kept as a rule");
  await sent.getByText("What was sent").click();
  await s.page.screenshot({ path: `${shots}/sent.png`, fullPage: true });
  for (const [name, options] of [["sent-phone", { viewport: { width: 390, height: 844 } }], ["sent-light", {}]]) {
    const v = await signIn(options);
    if (name === "sent-light") await v.page.evaluate(() => localStorage.setItem("careerforge-theme", "light"));
    await v.page.goto(`/applications/${job.id}`);
    await expect(v.page.getByRole("region", { name: /received your application/ })).toBeVisible({ timeout: 15000 });
    await v.page.waitForTimeout(600);
    await noOverflow(v.page);
    await v.page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
    await v.context.close();
  }

  stage = "withdraw, and turning consent off blocks the next one";
  await sent.getByRole("button", { name: "Withdraw" }).click();
  await expect(send).toBeVisible({ timeout: 15000 });
  assert.deepEqual([(await submissions())[0].status, (await tracked())[0].status], ["withdrawn", "Saved"]);
  await expect(send.getByLabel(/Allow sending/)).toHaveCount(0);
  await s.page.goto("/applications");
  await s.page.getByText("Your rules and history").click();
  const rules = s.page.getByRole("region", { name: "Your rules" });
  await expect(s.page.getByRole("region", { name: "History" }).getByText(/You allowed CareerForge/)).toBeVisible();
  await rules.getByLabel(/Allow sending to practice employers/).uncheck();
  await rules.getByRole("button", { name: "Save rules" }).click();
  await expect(rules.getByText("Saved.")).toBeVisible({ timeout: 15000 });
  const refused = await s.context.request.post("/api/v1/application-agent/send", { headers: { Origin: baseURL }, data: { jobId: job.id, answers } });
  assert.deepEqual([refused.status(), (await refused.json()).error.code], [409, "CONSENT"]);

  stage = "a cut-off run can continue";
  await db.query("insert into public.application_packages (user_id, job_id, status, state) select user_id, $2, 'running', jsonb_set(jsonb_set(jsonb_set(state, '{next}', '\"finish\"'), '{result}', 'null'), '{job,id}', to_jsonb($2::text)) from public.application_packages where user_id = $1 and job_id = $3", [user.id, other.id, job.id]);
  await s.page.goto(`/applications/${other.id}`);
  await s.page.getByRole("button", { name: "Continue" }).click();
  await expect(review).toBeVisible({ timeout: 30000 });
  await review.getByRole("button", { name: "Decline" }).click();
  await expect(s.page.getByRole("region", { name: "Declined application" })).toBeVisible({ timeout: 15000 });
  assert.deepEqual((await tracked()).map(item => item.status), ["Saved", "Saved"], "declining sends nothing");

  stage = "delete";
  await s.page.getByRole("button", { name: "Delete this text" }).click();
  await expect(s.page.getByRole("region", { name: "Declined application" })).toHaveCount(0);
  await expect.poll(async () => await saved(other.id) === undefined).toBe(true);

  stage = "the job panel and the list lead here";
  await s.page.goto("/applications");
  await expect(s.page.getByRole("link", { name: `Send it for ${job.title}` })).toHaveAttribute("href", `/applications/${job.id}`);
  await expect(s.page.getByRole("link", { name: `Write my application for ${other.title}` })).toHaveAttribute("href", `/applications/${other.id}`);

  stage = "signed-out access is refused";
  const anonymous = await browser.newContext({ baseURL });
  assert.equal((await anonymous.request.post("/api/v1/application-agent", { headers: { Origin: baseURL }, data: { jobId: job.id } })).status(), 401);
  assert.equal((await anonymous.request.post("/api/v1/application-agent/send", { headers: { Origin: baseURL }, data: { jobId: job.id, answers } })).status(), 401);
  await anonymous.close();
  console.log("Application agent live test passed.");
} catch (error) {
  console.error(`Application agent live test failed at: ${stage}`);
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
