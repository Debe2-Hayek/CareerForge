// Live check of "Delete my account" on DEVELOPMENT only: a temporary student with real data deletes themself through the
// page, then every table, the sign-in tables and the file storage are searched for any trace of them.
//   PLAYWRIGHT_BASE_URL=http://localhost:3000 EXPECTED_SUPABASE_PROJECT_REF=<dev ref> node --env-file=.env scripts/verify-delete-account-live.mjs
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { chooseFile, expect } from "./live-expect.mjs";
import { createClient } from "@supabase/supabase-js";
import { liveDb } from "./live-db.mjs";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
const expectedRef = process.env.EXPECTED_SUPABASE_PROJECT_REF;
const connection = (process.env.DIRECT_URL || process.env.DATABASE_URL || "").trim();
const shots = "test-results/delete-account-live";
const make = (role, name) => { const id = randomUUID(); return { id, role, name, email: `${id}@careerforge.invalid`, password: `Test-${randomUUID()}!` }; };
const [leaver, stayer, admin] = [make("student", `Leaver ${randomUUID()}`), make("student", "Staying Student"), make("admin", "Deletion Reviewer")];
const users = [leaver, stayer, admin];
const db = liveDb({ connectionString: connection, connectionTimeoutMillis: 15000, statement_timeout: 30000 });
const api = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const one = async (sql, params) => Object.values((await db.query(sql, params)).rows[0] ?? {})[0];
const pdf = () => ({ name: "diploma.pdf", mimeType: "application/pdf", buffer: Buffer.from(`%PDF-1.4\n% test ${randomUUID()}\n%%EOF\n`) });
const axe = readFileSync("node_modules/axe-core/axe.min.js", "utf8");
const violations = async page => { await page.evaluate(axe); return page.evaluate(() => window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] }).then(result => result.violations.map(item => `${item.id} ${item.nodes[0].html.slice(0, 120)}`))); };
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
/** Data in the tables that need care: links without a cascade, reviewer records and shared pages. */
async function addData(user) {
  await db.query("insert into public.education_records (user_id, request_id, institution, degree, start_date, end_date) values ($1, $2, 'Test University', 'B.S. Computer Science', '2020-09-01', '2024-06-01')", [user.id, randomUUID()]);
  const attempt = await one("insert into public.skill_check_attempts (user_id, skill, version, score, passed) values ($1, 'React', 2, 5, true) returning id", [user.id]);
  await db.query(`insert into public.skill_check_sessions (user_id, skill, version, timing_mode, started_at, deadline_at, state, result_id, finished_at)
    select $1, 'React', 2, 'standard', t, t + interval '10 minutes', 'submitted', $2, t + interval '5 minutes' from (select now() - interval '1 hour' t) s`, [user.id, attempt]);
  await db.query("insert into public.assistant_chats (id, user_id, title, messages) values ($1, $2, 'Test chat', '[]')", [randomUUID(), user.id]);
  await db.query("insert into public.trust_pages (user_id, enabled) values ($1, true)", [user.id]);
  await db.query("insert into public.saved_jobs (user_id, job_id) select $1, id from public.job_postings where is_active and owner_id is null limit 1", [user.id]);
  const own = `own-${randomUUID().replaceAll("-", "").slice(0, 24)}`;
  await db.query(`insert into public.job_postings (id, owner_id, source, is_fictional, title, company, initials, color, location, work_mode, employment_type, field, skills, description)
    values ($1, $2, 'own', false, 'Backend developer', 'Test company', 'TC', 'peach', 'Beirut', 'Remote', 'Full-time', 'other', '{React}', 'A job this student added for the account deletion test.')`, [own, user.id]);
  await db.query("insert into public.saved_jobs (user_id, job_id) values ($1, $2)", [user.id, own]);
  await db.query("insert into public.project_interviews (user_id, repo_owner, repo_name, status, decided_by) values ($1, 'octocat', 'hello-world', 'rejected', $2)", [user.id, admin.id]);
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
/** Every table where a row mentions the account id, its email or its unique name. */
async function traces(user) {
  const { rows } = await db.query(`select n.nspname s, c.relname t from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind = 'r' and (n.nspname in ('public', 'careerforge_internal', 'auth') or (n.nspname, c.relname) = ('storage', 'objects')) order by 1, 2`);
  assert.ok(rows.length > 60, "the search covers all tables");
  const found = [];
  for (const { s, t } of rows) {
    const n = Number(await one(`select count(*) from ${db.escapeIdentifier(s)}.${db.escapeIdentifier(t)} x where x::text ilike '%' || $1 || '%' or x::text ilike '%' || $2 || '%'`, [user.id, user.name]));
    if (n) found.push(`${s}.${t}:${n}`);
  }
  return found;
}
/** Calls a step the way the API would, inside a transaction that is always rolled back. */
async function asToken(user, amr, fn) {
  await db.query("begin");
  try {
    await db.query("select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)", [JSON.stringify({ sub: user.id, role: "authenticated", amr }), user.id]);
    await db.query("set local role authenticated");
    return (await one(`select public.${fn}()`)).status;
  } finally { await db.query("rollback"); }
}

try {
  if (!expectedRef || !connection) throw new Error("Set EXPECTED_SUPABASE_PROJECT_REF and a database URL.");
  if (expectedRef === "gmrribyxcpcmqlqhdwea") throw new Error("Never run this against production.");
  const url = new URL(connection);
  if (!url.hostname.includes(expectedRef) && !decodeURIComponent(url.username).endsWith(`.${expectedRef}`)) throw new Error("DATABASE_PROJECT_MISMATCH");
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL?.includes(expectedRef)) throw new Error("API_PROJECT_MISMATCH");
  await db.connect();
  for (const user of users) await createUser(user);
  for (const user of [leaver, stayer]) await addData(user);
  browser = await chromium.launch({ channel: process.platform === "win32" ? "msedge" : "chromium", headless: true });
  await mkdir(shots, { recursive: true });

  stage = "every link to a user is removed or emptied with the user";
  const { rows: links } = await db.query(`select conrelid::regclass::text t, confdeltype::text d, a.attname c from pg_constraint k join pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
    where contype = 'f' and confrelid in ('auth.users'::regclass, 'public.profiles'::regclass) and connamespace in ('public'::regnamespace, 'careerforge_internal'::regnamespace)`);
  for (const link of links) assert.equal(link.d, ["user_id", "id", "owner_id"].includes(link.c) ? "c" : "n", `${link.t}.${link.c}`);

  stage = "the database asks for a recent password itself";
  const now = Math.floor(Date.now() / 1000);
  for (const fn of ["begin_account_deletion", "finish_account_deletion"]) {
    assert.equal(await asToken(leaver, undefined, fn), "password");
    assert.equal(await asToken(leaver, [{ method: "password", timestamp: now - 600 }], fn), "password");
    assert.equal(await asToken(leaver, [{ method: "otp", timestamp: now }], fn), "password");
    assert.equal(await asToken(admin, [{ method: "password", timestamp: now }], fn), "admin");
    const { error } = await api().rpc(fn);
    assert.ok(error, "visitors cannot call it");
  }
  assert.equal(await asToken(leaver, [{ method: "password", timestamp: now }], "finish_account_deletion"), "deleted", "links without a cascade do not block it");

  stage = "upload a real proof file for both students";
  const a = await signIn(leaver);
  const b = await signIn(stayer);
  for (const { page } of [a, b]) {
    await page.goto("/account/verification", { waitUntil: "networkidle" }); // a file chosen before the page is ready is ignored
    await chooseFile(page.locator(".claim-row", { hasText: "B.S. Computer Science" }).locator('input[type="file"]'), pdf());
    await expect(page.getByText(/Proof sent for/)).toBeVisible({ timeout: 40000 });
  }
  const evidence = await one("select id from public.claim_evidence where user_id = $1", [leaver.id]);
  await db.query("insert into public.evidence_checks (evidence_id, status, prompt_version, extracted, findings, checked_by) values ($1, 'consistent', 'test', $2, '[]', $3)", [evidence, JSON.stringify({ name: leaver.name }), admin.id]);
  await db.query("insert into public.ai_runs (user_id, feature, input_hash, prompt_version, status, output, finished_at) values ($1, 'evidence_check', $2, 'test', 'complete', $3, now())", [admin.id, randomBytes(32).toString("hex"), JSON.stringify({ name: leaver.name })]);
  const before = await traces(leaver);
  assert.ok(before.some(t => t.startsWith("storage.objects")) && before.some(t => t.startsWith("public.ai_runs")) && before.length > 12, `enough to delete: ${before}`);
  const stayerBefore = await traces(stayer);
  const slug = await one("select slug from public.trust_pages where user_id = $1", [leaver.id]);
  const visitor = await (await browser.newContext({ baseURL })).newPage();
  await visitor.goto(`/v/${slug}`);
  await expect(visitor.getByText(leaver.name).first()).toBeVisible({ timeout: 40000 });
  // A sign-in on another device, still holding its token after the deletion.
  const oldDevice = api();
  const { data: { session } } = await oldDevice.auth.signInWithPassword({ email: leaver.email, password: leaver.password });

  stage = "pictures and accessibility";
  for (const [theme, width] of [["dark", 1280], ["light", 1280], ["dark", 390], ["light", 390]]) {
    const { context, page } = await signIn(leaver, { viewport: { width, height: 900 }, reducedMotion: "reduce" }, theme);
    await page.goto("/account/delete", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { level: 1, name: "Delete your account" })).toBeVisible();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "no sideways scrolling");
    assert.deepEqual(await violations(page), [], `${theme} ${width}`);
    await page.getByLabel("Your password").fill("placeholder");
    await page.getByLabel("Type DELETE to confirm").fill("DELETE");
    assert.deepEqual(await violations(page), [], `${theme} ${width} filled`);
    await page.screenshot({ path: `${shots}/${theme}-${width}.png`, fullPage: true });
    await context.close();
  }

  stage = "a wrong password deletes nothing";
  await a.page.goto("/account", { waitUntil: "networkidle" });
  await a.page.getByRole("link", { name: /Delete your account/ }).click();
  await expect(a.page).toHaveURL(/\/account\/delete$/);
  const button = a.page.getByRole("button", { name: "Delete my account" });
  await expect(button).toBeDisabled();
  await a.page.getByLabel("Your password").fill("not-the-password");
  await expect(button).toBeDisabled();
  await a.page.getByLabel("Type DELETE to confirm").fill("delete");
  await button.click();
  await expect(a.page.getByRole("main").getByRole("alert")).toContainText("Nothing was deleted", { timeout: 40000 });
  assert.equal(Number(await one("select count(*) from public.claim_evidence where user_id = $1", [leaver.id])), 1);
  await a.page.reload({ waitUntil: "networkidle" });
  await expect(a.page.getByRole("heading", { level: 1, name: "Delete your account" })).toBeVisible();

  stage = "administrators are sent away and refused";
  const r = await signIn(admin);
  await r.page.goto("/account/delete");
  await expect(r.page).toHaveURL(/\/admin$/, { timeout: 40000 });
  const refused = await r.page.request.post("/api/v1/account/delete", { headers: { Origin: baseURL }, data: { password: admin.password, confirm: "DELETE" } });
  assert.equal(refused.status(), 409);

  stage = "delete through the page";
  await a.page.evaluate(() => localStorage.setItem("careerforge-workshops:test", "private"));
  await a.page.getByLabel("Your password").fill(leaver.password);
  await a.page.getByLabel("Type DELETE to confirm").fill("DELETE");
  await button.click();
  await expect(a.page).toHaveURL(/\/goodbye$/, { timeout: 40000 });
  await expect(a.page.getByRole("heading", { level: 1, name: "Your account is deleted." })).toBeVisible();
  assert.deepEqual(await a.page.evaluate(() => Object.keys(localStorage).filter(key => key.includes("workshops"))), [], "this browser forgot the account");
  assert.deepEqual((await a.context.cookies()).filter(cookie => cookie.name.startsWith("sb-") && cookie.value), [], "signed out");
  assert.deepEqual(await violations(a.page), []);
  await a.page.screenshot({ path: `${shots}/goodbye.png` });

  stage = "no trace is left, and nobody else is touched";
  assert.deepEqual(await traces(leaver), []);
  assert.deepEqual(await traces(stayer), stayerBefore);
  await visitor.reload();
  await expect(visitor.getByText(leaver.name)).toHaveCount(0);
  const again = await api().auth.signInWithPassword({ email: leaver.email, password: leaver.password });
  assert.ok(again.error, "the old password no longer signs in");
  await a.page.goto("/account", { waitUntil: "networkidle" });
  await expect(a.page).toHaveURL(/\/login/);

  stage = "an old sign-in on another device can store nothing";
  const stale = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${session.access_token}` } } });
  const late = await stale.storage.from("claim-evidence").upload(`${leaver.id}/${randomUUID()}.pdf`, pdf().buffer, { contentType: "application/pdf" });
  assert.ok(late.error, "a file cannot be stored for a deleted account");
  assert.deepEqual(await traces(leaver), []);
  console.log("Delete account live check passed.");
} catch (error) {
  console.error(`Delete account live check failed at: ${stage}`);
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
