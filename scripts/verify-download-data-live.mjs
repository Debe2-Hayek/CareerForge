// Live check of "Download my data" on DEVELOPMENT only: a temporary student downloads their data through the page. The ZIP is
// opened with a normal unzip program and compared with what was stored; nothing of another student may be inside.
//   PLAYWRIGHT_BASE_URL=http://localhost:3000 EXPECTED_SUPABASE_PROJECT_REF=<dev ref> node --env-file=.env scripts/verify-download-data-live.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import { chooseFile, expect } from "./live-expect.mjs";
import { createClient } from "@supabase/supabase-js";
import { liveDb } from "./live-db.mjs";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
const expectedRef = process.env.EXPECTED_SUPABASE_PROJECT_REF;
const connection = (process.env.DIRECT_URL || process.env.DATABASE_URL || "").trim();
const shots = "test-results/download-data-live";
const make = (role, name) => { const id = randomUUID(); return { id, role, name, email: `${id}@careerforge.invalid`, password: `Test-${randomUUID()}!` }; };
const [rana, other, admin] = [make("student", "Rana Haddad"), make("student", `Other ${randomUUID()}`), make("admin", `Reviewer ${randomUUID()}`)];
const users = [rana, other, admin];
const db = liveDb({ connectionString: connection, connectionTimeoutMillis: 15000, statement_timeout: 30000 });
const api = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const one = async (sql, params) => Object.values((await db.query(sql, params)).rows[0] ?? {})[0];
const axe = readFileSync("node_modules/axe-core/axe.min.js", "utf8");
const violations = async page => { await page.evaluate(axe); return page.evaluate(() => window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] }).then(result => result.violations.map(item => `${item.id} ${item.nodes[0].html.slice(0, 120)}`))); };
/** Tables with student data that the download leaves out, each with its reason. A new table must be exported or listed here. */
const leftOut = { "careerforge_internal.practice_inbox": "an identical copy of what is in sent applications" };
let browser;
let stage = "setup";

async function createUser(user) {
  await db.query(`insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current, phone_change, phone_change_token, reauthentication_token)
    values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, extensions.crypt($3, extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '', '', '', '', '')`, [user.id, user.email, user.password]);
  await db.query("insert into auth.identities (id, provider_id, user_id, identity_data, provider, created_at, updated_at) values ($1, $2::text, $2::uuid, $3, 'email', now(), now())",
    [randomUUID(), user.id, JSON.stringify({ sub: user.id, email: user.email, email_verified: true })]);
  await db.query("update public.profiles set full_name = $2, headline = 'Student', self_reported_skills = '{React}', role = $3 where id = $1", [user.id, user.name, user.role]);
}
async function addData(user) {
  await db.query("insert into public.education_records (user_id, request_id, institution, degree, start_date, end_date) values ($1, $2, $3, 'B.S. Computer Science', '2020-09-01', '2024-06-01')", [user.id, randomUUID(), `University of ${user.name}`]);
  await db.query("insert into public.skill_check_attempts (user_id, skill, version, score, passed) values ($1, 'React', 2, 5, true)", [user.id]);
  await db.query("insert into public.assistant_chats (id, user_id, title, messages) values ($1, $2, 'Test chat', $3)", [randomUUID(), user.id, JSON.stringify([{ role: "user", text: `Question from ${user.name} <img src=x onerror=alert(1)>` }])]);
  await db.query("insert into public.trust_pages (user_id, enabled) values ($1, true)", [user.id]);
  await db.query("insert into public.saved_jobs (user_id, job_id) select $1, id from public.job_postings where is_active limit 1", [user.id]);
  const questions = JSON.stringify([{ id: "q1", question: "SECRET-QUESTION" }]);
  await db.query("insert into public.project_interviews (user_id, repo_owner, repo_name, status, questions) values ($1, 'octocat', 'waiting', 'ready', $2)", [user.id, questions]);
  await db.query("insert into public.project_interviews (user_id, repo_owner, repo_name, status, decided_by, decided_at, decision_note) values ($1, 'octocat', 'finished', 'rejected', $2, now(), 'Try again')", [user.id, admin.id]);
}
async function signIn(user, options = {}, theme = "dark") {
  const context = await browser.newContext({ baseURL, viewport: { width: 1280, height: 900 }, ...options });
  await context.addInitScript(value => localStorage.setItem("careerforge-theme", value), theme);
  const page = await context.newPage();
  await page.goto("/login");
  await page.getByLabel("Email address").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`^${baseURL}/(account|admin)$`), { timeout: 40000 });
  return { context, page };
}

try {
  if (!expectedRef || !connection) throw new Error("Set EXPECTED_SUPABASE_PROJECT_REF and a database URL.");
  if (expectedRef === "gmrribyxcpcmqlqhdwea") throw new Error("Never run this against production.");
  const url = new URL(connection);
  if (!url.hostname.includes(expectedRef) && !decodeURIComponent(url.username).endsWith(`.${expectedRef}`)) throw new Error("DATABASE_PROJECT_MISMATCH");
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL?.includes(expectedRef)) throw new Error("API_PROJECT_MISMATCH");
  await db.connect();

  stage = "every table with student data is exported or left out for a reason";
  const { rows: tables } = await db.query("select table_schema || '.' || table_name t from information_schema.columns where column_name = 'user_id' and table_schema in ('public', 'careerforge_internal') order by 1");
  const source = await one("select pg_get_functiondef('public.export_my_data()'::regprocedure)");
  assert.ok(tables.length > 25);
  assert.deepEqual(tables.map(row => row.t).filter(name => !new RegExp(`${name.replace(".", "\\.")}\\b`).test(source) && !leftOut[name]), []);
  assert.ok((await api().rpc("export_my_data")).error, "visitors cannot call it");

  for (const user of users) await createUser(user);
  for (const user of [rana, other]) await addData(user);
  browser = await chromium.launch({ channel: process.platform === "win32" ? "msedge" : "chromium", headless: true });
  rmSync(shots, { recursive: true, force: true });
  await mkdir(`${shots}/zip`, { recursive: true });

  stage = "upload a proof file";
  const { page } = await signIn(rana);
  const proof = Buffer.from(`%PDF-1.4\n% test ${randomUUID()}\n%%EOF\n`);
  await page.goto("/account/verification", { waitUntil: "networkidle" }); // a file chosen before the page is ready is ignored
  await chooseFile(page.locator(".claim-row", { hasText: "B.S. Computer Science" }).locator('input[type="file"]'), { name: "diploma.pdf", mimeType: "application/pdf", buffer: proof });
  await expect(page.getByText(/Proof sent for/)).toBeVisible({ timeout: 40000 });

  stage = "download through the page";
  await page.goto("/account", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: /Download your data/ }).click();
  await expect(page).toHaveURL(/\/account\/data$/);
  const [download] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), page.getByRole("button", { name: "Download my data" }).click()]);
  assert.match(download.suggestedFilename(), /^careerforge-data-\d{4}-\d\d-\d\d\.zip$/);
  await download.saveAs(`${shots}/data.zip`);
  await expect(page.getByText("Saved. Look in your downloads folder.")).toBeVisible();

  stage = "open it with a normal unzip program";
  if (process.platform === "win32") execFileSync("C:/Windows/System32/tar.exe", ["-xf", resolve(`${shots}/data.zip`), "-C", resolve(`${shots}/zip`)]);
  else execFileSync("unzip", ["-q", `${shots}/data.zip`, "-d", `${shots}/zip`]);
  assert.deepEqual(readdirSync(`${shots}/zip/proof`), ["01-diploma.pdf"]);
  assert.ok(readFileSync(`${shots}/zip/proof/01-diploma.pdf`).equals(proof), "the file is unchanged");
  const json = readFileSync(`${shots}/zip/your-data.json`, "utf8");
  const html = readFileSync(`${shots}/zip/your-data.html`, "utf8");
  const data = JSON.parse(json);
  assert.equal(data.account.email, rana.email);
  assert.equal(data.education[0].institution, "University of Rana Haddad");
  assert.equal(data.verification[0].files[0].file_name, "diploma.pdf");
  assert.equal(data.skill_checks[0].score, 5);
  assert.ok(data.saved_jobs[0].title && data.checked_facts_page && data.assistant_chats.length === 1);
  assert.deepEqual(data.project_interviews.map(item => item.repo_name).sort(), ["finished", "waiting"]);
  for (const text of [json, html]) for (const secret of ["SECRET-QUESTION", other.id, other.name, admin.id, admin.name, rana.password, "encrypted_password"]) assert.ok(!text.includes(secret), secret);

  stage = "the readable page";
  for (const colorScheme of ["dark", "light"]) {
    const context = await browser.newContext({ colorScheme, viewport: { width: 1000, height: 900 } });
    const file = await context.newPage();
    file.on("dialog", () => { throw new Error("Text from the account ran as code"); });
    await file.goto(pathToFileURL(resolve(`${shots}/zip/your-data.html`)).href);
    await expect(file.getByRole("heading", { level: 1, name: "Your CareerForge data" })).toBeVisible();
    assert.equal(await file.locator("img").count(), 0);
    await file.screenshot({ path: `${shots}/file-${colorScheme}.png`, fullPage: true });
    await context.close();
  }

  stage = "pictures and accessibility";
  for (const [theme, width] of [["dark", 1280], ["light", 1280], ["dark", 390], ["light", 390]]) {
    const s = await signIn(rana, { viewport: { width, height: 900 }, reducedMotion: "reduce" }, theme);
    await s.page.goto("/account/data", { waitUntil: "networkidle" });
    await expect(s.page.getByRole("heading", { level: 1, name: "Your data" })).toBeVisible();
    assert.ok(await s.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "no sideways scrolling");
    assert.deepEqual(await violations(s.page), [], `${theme} ${width}`);
    await s.page.screenshot({ path: `${shots}/${theme}-${width}.png`, fullPage: true });
    await s.context.close();
  }

  stage = "visitors get nothing";
  const visitor = await browser.newContext({ baseURL });
  assert.equal((await visitor.request.get("/api/v1/account/export")).status(), 401);
  assert.ok(existsSync(`${shots}/data.zip`));
  console.log("Download data live check passed.");
} catch (error) {
  console.error(`Download data live check failed at: ${stage}`);
  console.error(error.message);
  process.exitCode = 1;
} finally {
  try {
    for (const user of users) {
      const { rows } = await db.query("select name from storage.objects where bucket_id = 'claim-evidence' and (storage.foldername(name))[1] = $1", [user.id]);
      if (!rows.length) continue;
      await db.query("delete from public.claim_evidence where user_id = $1", [user.id]);
      const client = api();
      await client.auth.signInWithPassword({ email: user.email, password: user.password });
      const removed = await client.storage.from("claim-evidence").remove(rows.map(row => row.name));
      if (removed.error) console.error("File cleanup failed for a test user.");
    }
    await db.query("delete from public.skill_check_sessions where user_id = any($1::uuid[])", [users.map(u => u.id)]);
    await db.query("delete from auth.users where id = any($1::uuid[])", [users.map(u => u.id)]);
    console.log("Temporary accounts and files removed.");
  } catch (error) { console.error("Cleanup failed:", error.message); process.exitCode = 1; }
  await db.end().catch(() => {});
  await browser?.close();
}
