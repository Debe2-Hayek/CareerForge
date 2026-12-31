// Live check of the admin pages on DEVELOPMENT only (no AI). A temporary admin adds a practice job
// and a real opening, edits, hides, shows and deletes them, changes a job source and reads the
// statistics and the action log. A temporary student finds the new jobs at once, and is refused by the
// pages, the API and the database. One imported source is switched off and on again; its settings are
// put back whatever happens.
//   PLAYWRIGHT_BASE_URL=http://localhost:3000 EXPECTED_SUPABASE_PROJECT_REF=<dev ref> node --env-file=.env scripts/verify-admin-pages-live.mjs
import { choose } from "./choose.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { liveDb } from "./live-db.mjs";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "@playwright/test";
import { expect } from "./live-expect.mjs";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
const expectedRef = process.env.EXPECTED_SUPABASE_PROJECT_REF;
const connection = (process.env.DIRECT_URL || process.env.DATABASE_URL || "").trim();
const shots = "test-results/admin-pages-live";
const make = (role, name) => { const id = randomUUID(); return { id, role, name, email: `${id}@careerforge.invalid`, password: `Test-${randomUUID()}!` }; };
const admin = make("admin", "Page Admin"), student = make("student", "Rana Haddad"), users = [admin, student];
const db = liveDb({ connectionString: connection, connectionTimeoutMillis: 15000, statement_timeout: 15000 });
const mark = randomUUID().slice(0, 6), PRACTICE = `Practice analyst ${mark}`, REAL = `Junior accountant ${mark}`;
let browser, stage = "setup", before = [], imported;
const jobIds = [];
async function createUser(user) {
  await db.query(`insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current, phone_change, phone_change_token, reauthentication_token)
    values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, extensions.crypt($3, extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '', '', '', '', '')`, [user.id, user.email, user.password]);
  await db.query(`insert into auth.identities (id, provider_id, user_id, identity_data, provider, created_at, updated_at) values ($1, $2::text, $2::uuid, $3, 'email', now(), now())`,
    [randomUUID(), user.id, JSON.stringify({ sub: user.id, email: user.email, email_verified: true })]);
  await db.query("update public.profiles set full_name = $2, headline = 'Test', role = $3 where id = $1", [user.id, user.name, user.role]);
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
const direct = async user => {
  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
  await client.auth.signInWithPassword({ email: user.email, password: user.password });
  return client;
};
const noOverflow = async page => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "no sideways scrolling");
const row = (page, title) => page.locator("main li", { hasText: title });
const idOf = async title => (await db.query("select id from public.job_postings where title = $1", [title])).rows[0]?.id;
const send = (page, method, path, body) => page.evaluate(async ([method, path, body]) => { const answer = await fetch(`/api/v1/admin/${path}`, { method, headers: { "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: answer.status, body: await answer.json().catch(() => null) }; }, [method, path, body]);
async function fill(page, job) {
  await page.getByLabel("Job title").fill(job.title); await page.getByLabel("Company", { exact: true }).fill(job.company); await page.getByLabel("Place", { exact: true }).fill("Beirut, Lebanon");
  await choose(page.locator("#job-level"), "entry"); await choose(page.locator("#job-field"), job.field);
  await page.getByLabel("Description", { exact: true }).fill(job.description);
}

try {
  if (!expectedRef || !connection) throw new Error("Set EXPECTED_SUPABASE_PROJECT_REF and a database URL.");
  const url = new URL(connection);
  if (!url.hostname.includes(expectedRef) && !decodeURIComponent(url.username).endsWith(`.${expectedRef}`)) throw new Error("DATABASE_PROJECT_MISMATCH");
  if (expectedRef === "gmrribyxcpcmqlqhdwea") throw new Error("Never run this against production.");
  await db.connect();
  before = (await db.query("select source, enabled, tier from public.job_sources")).rows;
  await mkdir(shots, { recursive: true });
  for (const user of users) await createUser(user);
  browser = await chromium.launch({ channel: "msedge" });
  const { page } = await signIn(admin), { page: learner } = await signIn(student);

  stage = "an empty form says everything that is missing";
  await page.goto("/admin/jobs");
  await page.getByRole("link", { name: "Add a job" }).click();
  await expect(page.getByRole("heading", { name: "Add a job", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Add job" }).click();
  await expect(page.locator("#job-title")).toBeFocused();
  for (const text of ["Job title is missing.", "Choose the level.", "Add at least one skill", "Paste the full link", "Choose the last day"]) await expect(page.getByText(text)).toBeVisible();

  stage = "add a real opening, with skills found in the text";
  await fill(page, { title: REAL, company: "Cedar Foods", field: "finance", description: "Keep the books of a small food company in Excel, prepare monthly reports in Power BI and answer questions from the manager." });
  await page.getByRole("button", { name: "Excel", exact: true }).click();
  await page.locator("#job-skills").fill("Bookkeeping"); await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Remove Bookkeeping" })).toBeVisible();
  const last = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  await page.getByLabel("Last day to apply").fill(last); await page.getByLabel("Link to the employer's page").fill("https://example.com/jobs/1");
  await page.screenshot({ path: `${shots}/1-form.png`, fullPage: true });
  await page.getByRole("button", { name: "Add job" }).click();
  await expect(page.getByText("The job is added.")).toBeVisible({ timeout: 30000 });
  await expect(row(page, REAL)).toContainText("Open until");
  jobIds.push(await idOf(REAL));
  const saved = (await db.query("select source, is_active, is_fictional, skills, expires_at::text, meaning is not null as meaning from public.job_postings where id = $1", [jobIds[0]])).rows[0];
  assert.deepEqual([saved.source, saved.is_active, saved.is_fictional, saved.skills], ["careerforge", true, false, ["Excel", "Bookkeeping"]]);

  stage = "add a practice job";
  await page.goto("/admin/jobs/new");
  await page.getByText("A practice job").click();
  await expect(page.getByLabel("Last day to apply")).toHaveCount(0);
  await fill(page, { title: PRACTICE, company: "Sample Data House", field: "data", description: "A practice job for trying an application. Clean small tables with SQL and explain the result in plain words." });
  await page.locator("#job-skills").fill("SQL"); await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Add job" }).click();
  await expect(page.getByText("The job is added.")).toBeVisible({ timeout: 30000 });
  jobIds.push(await idOf(PRACTICE));

  stage = "a student finds both at once";
  await learner.goto(`/jobs?q=${encodeURIComponent(REAL)}`);
  const card = learner.locator(".job-card").filter({ hasText: REAL }), dialog = learner.getByRole("dialog");
  await expect(card).toContainText("added by the CareerForge team", { timeout: 30000 });
  await card.locator("button.job-title").click();
  await expect(dialog).toContainText("chosen by the CareerForge team");
  await expect(dialog).toContainText("the employer's own page");
  await expect(dialog.getByRole("link", { name: /^Apply on Cedar Foods/ })).toHaveAttribute("href", "https://example.com/jobs/1");
  await learner.screenshot({ path: `${shots}/2-student-job.png`, fullPage: true });
  const client = await direct(student), visible = await client.from("job_postings").select("id").in("id", jobIds);
  assert.equal(visible.data?.length, 2, "both postings are readable for a student");

  stage = "edit";
  await page.goto(`/admin/jobs/${jobIds[0]}`);
  await expect(page.getByLabel("Last day to apply")).toHaveValue(last);
  await page.getByLabel("Salary (optional)").fill("$900 a month");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved. Students see the new version now.")).toBeVisible({ timeout: 30000 });
  assert.equal((await send(page, "PUT", `jobs/${jobIds[0]}`, { practice: false, title: REAL })).status, 400);

  stage = "hide and show";
  await page.goto(`/admin/jobs?q=${mark}`);
  await expect(page.locator("main ul > li")).toHaveCount(2);
  await page.getByRole("button", { name: `Hide ${REAL}` }).click();
  await expect(row(page, REAL)).toHaveCount(0, { timeout: 30000 });
  assert.equal((await client.from("job_postings").select("id").eq("id", jobIds[0]).eq("is_active", true)).data?.length, 0, "a hidden job is not open for students");
  await page.goto(`/admin/jobs?show=hidden&q=${mark}`);
  await expect(row(page, REAL)).toContainText("Hidden from students");
  await page.getByRole("button", { name: `Show ${REAL}` }).click();
  await expect(row(page, REAL)).toHaveCount(0, { timeout: 30000 });

  stage = "a job in use cannot be deleted, an unused one can";
  await db.query("insert into public.saved_jobs (user_id, job_id) values ($1, $2)", [student.id, jobIds[0]]);
  await page.goto(`/admin/jobs/${jobIds[0]}`);
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Hide it instead")).toBeVisible({ timeout: 30000 });
  await page.goto(`/admin/jobs/${jobIds[1]}`);
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/admin\/jobs$/, { timeout: 30000 });
  assert.equal(await idOf(PRACTICE), undefined);

  stage = "an imported job can only be hidden";
  imported = (await db.query("select id, source from public.job_postings where source not in ('fictional','careerforge') and is_active and hidden_at is null and duplicate_of is null order by fetched_at desc nulls last limit 1")).rows[0];
  if (imported) {
    assert.equal((await send(page, "DELETE", `jobs/${imported.id}`)).status, 409);
    assert.equal((await send(page, "PATCH", `jobs/${imported.id}`, { hidden: true })).status, 200);
    await db.query("update public.job_postings set is_active = true where id = $1", [imported.id]);
    assert.equal((await db.query("select is_active from public.job_postings where id = $1", [imported.id])).rows[0].is_active, false, "an import cannot bring a hidden job back");
    assert.equal((await send(page, "PATCH", `jobs/${imported.id}`, { hidden: false })).status, 200);
  }

  stage = "sources";
  await page.goto("/admin/sources");
  assert.match(await (await page.request.get("/admin/sources")).text(), /CareerForge prepares it/, "the choices are readable before any script runs");
  const own = page.locator("main li", { hasText: "Added by the CareerForge team" });
  await expect(own).toContainText("Always on");
  await page.screenshot({ path: `${shots}/3-sources.png`, fullPage: true });
  await choose(page.locator("#tier-careerforge"), "3");
  await expect(own.getByText("Saved.")).toBeVisible({ timeout: 30000 });
  assert.equal((await send(page, "PUT", "sources", { source: "careerforge", enabled: false, tier: 3 })).status, 400);
  assert.equal((await send(page, "PUT", "sources", { source: "himalayas", enabled: true, tier: 1 })).status, 400);
  const refused = await learner.evaluate(async id => { const answer = await fetch("/api/v1/application-agent", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId: id }) }); return { status: answer.status, text: await answer.text() }; }, jobIds[0]);
  assert.match(refused.text, /EMPLOYER_PAGE_ONLY|employer's own page/, JSON.stringify(refused));
  const lever = page.locator("main li", { hasText: "Lever" }).first();
  await lever.locator("input[role=switch]").click({ force: true });
  await expect(page.getByRole("alertdialog")).toContainText("Switch off Lever?");
  await page.getByRole("button", { name: "Keep it on" }).click();
  assert.equal((await db.query("select enabled from public.job_sources where source = 'lever'")).rows[0].enabled, true);

  stage = "statistics";
  await page.goto("/admin/statistics");
  for (const name of ["New students", "From saved to offer", "What students use", "Open jobs by field"]) await expect(page.getByRole("heading", { name })).toBeVisible();
  const counts = (await send(page, "GET", "analytics")).body;
  const real = (await db.query("select count(*)::int as n from public.profiles where role <> 'admin'")).rows[0].n;
  assert.ok(Math.abs(counts.students - real) <= 3, `${counts.students} and ${real}`);
  assert.ok(!JSON.stringify(counts).includes("Rana"), "no names");

  stage = "action log";
  await page.goto("/admin/log?area=job"); await expect(page.locator("main")).toHaveCount(1);
  for (const text of [`added a job: ${REAL}`, `edited a job: ${REAL}`, "Salary: nothing → $900 a month", `hid a job: ${REAL}`, `deleted a job: ${PRACTICE}`]) await expect(page.locator("main")).toContainText(text);
  await page.goto("/admin/log?area=source"); await expect(page.locator("main")).toHaveCount(1);
  await expect(page.locator("main")).toContainText("Employer's page only");
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Latest admin actions" })).toBeVisible();

  stage = "a student is refused everywhere";
  for (const path of ["jobs", "jobs/new", `jobs/${jobIds[0]}`, "sources", "statistics", "log"]) {
    await learner.goto(`/admin/${path}`);
    await expect(learner.getByRole("heading", { level: 1 }).first()).not.toHaveText(/^(Jobs|Add a job|Edit a job|Job sources|Statistics|Action log)$/);
  }
  for (const [method, path, body] of [["POST", "jobs", { a: 1 }], ["PUT", `jobs/${jobIds[0]}`, { a: 1 }], ["PATCH", `jobs/${jobIds[0]}`, { hidden: true }], ["DELETE", `jobs/${jobIds[0]}`], ["GET", "sources"], ["PUT", "sources", { a: 1 }], ["GET", "analytics"], ["GET", "audit-log"]]) assert.equal((await send(learner, method, path, body)).status, 403, `${method} ${path}`);
  for (const [name, values] of [["save_admin_job", { p_id: null, p: {} }], ["set_admin_job_hidden", { p_id: jobIds[0], p_hidden: true }], ["delete_admin_job", { p_id: jobIds[0] }], ["save_job_source", { p_source: "lever", p_enabled: false, p_tier: 2 }], ["admin_statistics", {}], ["read_admin_log", { p_area: null, p_before: null, p_limit: 5 }]]) assert.equal((await client.rpc(name, values)).error?.code, "42501", name);
  assert.equal((await client.from("admin_log").select("id").limit(1)).data?.length ?? 0, 0, "the log is empty for a student");
  assert.ok((await client.from("job_postings").insert({ id: "x", title: "x" })).error);
  assert.ok((await (await direct(admin)).from("admin_log").delete().gt("id", 0)).error, "not even an admin can delete a line");

  stage = "phone and light theme";
  for (const [name, width, theme] of [["phone-dark", 390, "dark"], ["phone-light", 390, "light"], ["light", 1280, "light"], ["dark", 1280, "dark"]]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(theme => localStorage.setItem("careerforge-theme", theme), theme);
    for (const path of ["jobs", `jobs/${jobIds[0]}`, "sources", "statistics", "log"]) {
      await page.goto(`/admin/${path}`); await expect(page.locator("main")).toHaveCount(1); await page.waitForTimeout(400); await noOverflow(page);
      await page.screenshot({ path: `${shots}/${path.split("/").length > 1 ? "edit" : path}-${name}.png`, fullPage: true });
    }
  }
  console.log("Admin pages live test passed.");
} catch (error) {
  console.error(`Admin pages live test failed at: ${stage}`);
  console.error(error.message);
  process.exitCode = 1;
} finally {
  try {
    for (const row of before) await db.query("update public.job_sources set enabled = $2, tier = $3 where source = $1 and (enabled, tier) is distinct from ($2, $3)", [row.source, row.enabled, row.tier]);
    if (imported) await db.query("update public.job_postings set hidden_at = null, is_active = true where id = $1 and hidden_at is not null", [imported.id]);
    const ids = (await db.query("select id from public.job_postings where title = any($1)", [[PRACTICE, REAL]])).rows.map(row => row.id);
    await db.query("delete from public.saved_jobs where job_id = any($1)", [ids]);
    await db.query("delete from public.job_postings where id = any($1)", [ids]);
    await db.query("delete from public.admin_log where actor_id = $1", [admin.id]);
    await db.query("delete from auth.users where id = any($1::uuid[])", [users.map(user => user.id)]);
    console.log("Temporary accounts, jobs and log lines removed; job sources are as before.");
  } catch (error) { console.error("Cleanup failed:", error.message); process.exitCode = 1; }
  await db.end().catch(() => {});
  await browser?.close();
}
