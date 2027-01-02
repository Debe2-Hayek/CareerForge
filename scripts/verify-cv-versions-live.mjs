// Live check of earlier CV versions on DEVELOPMENT only: a temporary student edits the CV in the builder, opens an earlier version,
// restores it, undoes that, names, prints and deletes versions; a job marked as applied keeps the CV; nobody else can open one.
//   PLAYWRIGHT_BASE_URL=http://localhost:3000 EXPECTED_SUPABASE_PROJECT_REF=<dev ref> node --env-file=.env scripts/verify-cv-versions-live.mjs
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
const shots = "test-results/cv-versions-live";
const make = name => { const id = randomUUID(); return { id, name, email: `${id}@careerforge.invalid`, password: `Test-${randomUUID()}!` }; };
const [rana, other] = [make("Rana Haddad"), make("Other Student")];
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
const cv = summary => JSON.stringify({ notes: "private notes", theme: "indigo", custom: null, mode: "dark", photo: null, cvPhoto: true, cvStyle: "bullet", data: {
  name: rana.name, role: "Frontend Developer", summary, email: "rana@example.invalid", phone: "", linkedin: "", github: "", website: "", location: "Beirut",
  experience: [{ company: "Cedar Studio", title: "Web Intern", period: "2025", location: "Beirut", bullets: ["Built the booking page", ""] }], activities: [],
  education: [{ school: "Example University", degree: "BSc Computer Science", period: "2023 - 2027" }], skills: ["React", "CSS"], languages: ["Arabic", "English"], projects: [{ name: "Study planner", description: "Plans a week of study" }] } });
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
  await db.query("insert into public.portfolio_sites (user_id, draft, updated_at) values ($1, $2, now() - interval '1 day')", [rana.id, cv("First summary")]);
  browser = await chromium.launch({ channel: process.platform === "win32" ? "msedge" : "chromium", headless: true });
  rmSync(shots, { recursive: true, force: true });
  await mkdir(shots, { recursive: true });

  stage = "edit the CV in the builder; the one before is kept";
  const { page } = await signIn(rana);
  const errors = []; page.on("pageerror", error => errors.push(error.message));
  await page.goto("/documents", { waitUntil: "networkidle" });
  await page.getByRole("tab", { name: "CV", exact: true }).click();
  await page.getByRole("tab", { name: "International" }).click();
  const summary = page.locator(".cv.ats h2:has-text('Summary') + p");
  await summary.fill("Second summary"); await summary.blur();
  await page.getByRole("button", { name: "Earlier versions" }).click(); // saves the last edit by itself
  await expect(page.getByRole("heading", { level: 1, name: "CV versions" })).toBeVisible();
  const list = page.getByRole("navigation", { name: "Versions" }).getByRole("link");
  await expect(list).toHaveCount(2);
  await expect(list.first()).toContainText("Edited the summary");

  stage = "open the earlier version";
  await list.nth(1).click();
  await expect(page.getByText("What you changed since then")).toBeVisible();
  await expect(page.getByText("Changed the CV style to International")).toBeVisible();
  const paper = page.getByRole("region", { name: "The CV" });
  await expect(paper).toContainText("Study planner");
  assert.equal(await paper.locator("button:visible, [contenteditable]").count(), 0, "an old version cannot be edited");
  await expect(paper).not.toContainText("private notes");
  const opened = page.url();

  stage = "print it: only the CV, from the top of the first page";
  await page.emulateMedia({ media: "print" });
  const box = await page.locator(".pb-cv-copy .cv").boundingBox();
  assert.ok(box.y < 60, `the CV starts ${box.y}px down the page`);
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), "rgb(255, 255, 255)", "the sheet is white in the dark theme too");
  assert.equal(await page.locator(".pb-cv-copy li:visible").count(), 2, "an empty bullet is not printed");
  const pages = async path => ((await page.pdf({ path, preferCSSPageSize: true, printBackground: true })).toString("latin1").match(/\/Type\s*\/Page\b/g) ?? []).length;
  assert.equal(await pages(`${shots}/version.pdf`), 1, "a short CV is one page");
  await page.emulateMedia({ media: null });
  await page.goto("/documents", { waitUntil: "networkidle" });
  await page.getByRole("tab", { name: "CV", exact: true }).click();
  for (const style of ["Professional bullet", "Modern", "International"]) {
    await page.getByRole("tab", { name: style }).click();
    assert.equal(await pages(`${shots}/${style}.pdf`), 1, `${style} prints one page`);
    await page.emulateMedia({ media: "print" });
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), "rgb(255, 255, 255)", style);
    await page.emulateMedia({ media: null });
  }
  await expect(page.getByText(/^Saved /)).toBeVisible(); // the style changes are saved before leaving
  await page.goto(opened, { waitUntil: "networkidle" });

  stage = "restore, then undo";
  await page.getByRole("button", { name: "Restore" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Your CV now" })).toBeVisible();
  await expect(list).toHaveCount(3);
  const draft = async () => (await db.query("select draft from public.portfolio_sites where user_id = $1", [rana.id])).rows[0].draft;
  assert.equal((await draft()).data.summary, "First summary");
  await list.nth(1).click();
  await page.getByRole("button", { name: "Restore" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Your CV now" })).toBeVisible();
  assert.equal((await draft()).data.summary, "Second summary", "the restore was undone");

  stage = "a CV that changed elsewhere is not overwritten";
  await page.goto(opened, { waitUntil: "networkidle" });
  await db.query("update public.portfolio_sites set revision = gen_random_uuid() where user_id = $1", [rana.id]);
  await page.getByRole("button", { name: "Restore" }).click();
  await expect(page.getByText("Your CV changed in another tab or device.")).toBeVisible();
  assert.equal((await draft()).data.summary, "Second summary");

  stage = "keep under a name, rename, and keep the CV of an application";
  await page.goto("/documents/versions", { waitUntil: "networkidle" });
  await page.getByLabel("Keep this CV under a name").fill("CV for internships");
  await page.getByRole("button", { name: "Keep", exact: true }).click();
  await expect(list.filter({ hasText: "CV for internships" })).toHaveCount(1);
  const job = (await db.query("select id, title from public.job_postings where is_active order by id limit 1")).rows[0];
  await db.query("insert into public.saved_jobs (user_id, job_id, status) values ($1, $2, 'Applied')", [rana.id, job.id]);
  await page.reload({ waitUntil: "networkidle" });
  await list.filter({ hasText: "CV for internships" }).click();
  await expect(page.getByText("Your CV when you applied to")).toBeVisible();
  await page.getByRole("button", { name: "Change the name" }).click();
  await page.getByLabel("Name of this version").fill("Summer 2027");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Summer 2027" })).toBeVisible();

  stage = "another student cannot open it";
  const stranger = await signIn(other);
  await stranger.page.goto(opened);
  await expect(stranger.page.getByText("No CV yet.")).toBeVisible();
  const id = new URL(opened).searchParams.get("version");
  assert.equal((await stranger.context.request.post("/api/v1/cv-versions", { headers: { Origin: baseURL }, data: { action: "delete", id } })).status(), 404);
  await stranger.context.close();
  const visitor = await browser.newContext({ baseURL });
  assert.equal((await visitor.request.get("/api/v1/cv-versions")).status(), 401);
  await visitor.close();

  stage = "pictures and accessibility";
  const named = page.url();
  const looks = async (theme, width) => {
    const s = await signIn(rana, { viewport: { width, height: 900 } }, theme);
    for (const [name, address] of [["now", "/documents/versions"], ["version", opened], ["applied", named], ["builder", "/documents"]]) {
      await s.page.goto(address, { waitUntil: "networkidle" });
      if (name !== "builder") {
        assert.ok(await s.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no sideways scrolling: ${name} ${width}`);
        assert.deepEqual(await violations(s.page), [], `${name} ${theme} ${width}`);
      }
      await s.page.screenshot({ path: `${shots}/${name}-${theme}-${width}.png` });
    }
    await s.context.close();
  };
  for (const width of [1280, 390]) await Promise.all([looks("dark", width), looks("light", width)]);

  stage = "delete a version";
  await page.goto(opened, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Delete this version" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Your CV now" })).toBeVisible();
  await page.goto(opened);
  await expect(page.getByText("This version is no longer there")).toBeVisible();
  assert.deepEqual(errors, []);
  console.log("PASS: CV versions: kept while editing, opened read-only, printed, restored and undone, conflict refused, named, kept for an application, private, deleted; both themes and sizes.");
} catch (error) {
  console.error(`CV versions live test failed at: ${stage}\n${error.message}`);
  process.exitCode = 1;
} finally {
  await browser?.close().catch(() => {});
  try { for (const user of [rana, other]) await db.query("delete from auth.users where id = $1", [user.id]); console.log("Temporary accounts and versions removed."); }
  catch (error) { console.error("Clean-up failed:", error.message); process.exitCode = 1; }
  await db.end().catch(() => {});
}
