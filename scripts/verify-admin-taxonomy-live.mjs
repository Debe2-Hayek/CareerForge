// Live check of the careers, skills and courses pages on DEVELOPMENT only (no AI). A temporary admin adds a
// career whose skills come from the open jobs, changes and hides a built-in one, adds a skill and a free
// course. A temporary student sees each change in Career analysis, the planner's list, the profile and Free
// courses, and is refused by the pages, the API and the database. Everything is put back at the end.
//   PLAYWRIGHT_BASE_URL=http://localhost:3000 EXPECTED_SUPABASE_PROJECT_REF=<dev ref> node --env-file=.env scripts/verify-admin-taxonomy-live.mjs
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
const shots = "test-results/admin-taxonomy-live";
const make = (role, name) => { const id = randomUUID(); return { id, role, name, email: `${id}@careerforge.invalid`, password: `Test-${randomUUID()}!` }; };
const admin = make("admin", "List Admin"), student = make("student", "Rana Haddad"), users = [admin, student];
const db = liveDb({ connectionString: connection, connectionTimeoutMillis: 15000, statement_timeout: 15000 });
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
const send = (page, method, path, body) => page.evaluate(async ([method, path, body]) => { const answer = await fetch(`/api/v1/admin/${path}`, { method, headers: { "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: answer.status, body: await answer.json().catch(() => null) }; }, [method, path, body]);
const mark = randomUUID().slice(0, 5), CAREER = `Release Builder ${mark}`, SKILL = `Ledgerly ${mark}`, COURSE = `Packaging basics ${mark}`, LINK = `https://example.com/${mark}`;
let browser, stage = "setup", kept, jobId;
const tables = { career_settings: "id", skill_names: "name", course_settings: "url" };

try {
  if (!expectedRef || !connection) throw new Error("Set EXPECTED_SUPABASE_PROJECT_REF and a database URL.");
  const url = new URL(connection);
  if (!url.hostname.includes(expectedRef) && !decodeURIComponent(url.username).endsWith(`.${expectedRef}`)) throw new Error("DATABASE_PROJECT_MISMATCH");
  if (expectedRef === "gmrribyxcpcmqlqhdwea") throw new Error("Never run this against production.");
  await db.connect();
  const found = {};
  for (const [table, key] of Object.entries(tables)) found[table] = (await db.query(`select ${key} as key from public.${table}`)).rows.map(item => item.key);
  if (found.career_settings.includes("frontend")) throw new Error("The Frontend career has admin changes on development; put it back to standard first.");
  kept = found;
  await mkdir(shots, { recursive: true });
  for (const user of users) await createUser(user);
  await db.query("update public.profiles set self_reported_skills = array['MS Excel', 'Kubernetes'] where id = $1", [student.id]);
  browser = await chromium.launch({ channel: "msedge" });
  const { page } = await signIn(admin), { page: learner } = await signIn(student);

  stage = "add a career from the open jobs";
  await page.goto("/admin/careers/new");
  await page.getByRole("button", { name: "Add career" }).click();
  await expect(page.getByText("The name is missing.")).toBeVisible();
  await page.getByLabel("Career", { exact: true }).fill(CAREER);
  await page.getByLabel("What this person does").fill("Builds and ships new versions of the software.");
  await choose(page.locator("#career-field"), "cloud");
  await page.locator("#career-titles").fill("devops engineer"); await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Look in the jobs" }).click();
  await expect(page.getByText(/open jobs from \d+ companies/)).toBeVisible({ timeout: 30000 });
  await page.getByRole("button", { name: /Add the \d+ most asked for/ }).click();
  await expect(page.getByRole("button", { name: "Remove Kubernetes" })).toBeVisible();
  if (!await page.getByRole("button", { name: "Remove Excel" }).count()) { await page.locator("#career-skills").fill("ms excel"); await page.keyboard.press("Enter"); }
  await expect(page.getByRole("button", { name: "Remove Excel" })).toBeVisible();
  await choose(page.getByLabel("Importance of Excel"), "critical");
  await page.locator("#career-skills").fill("Packaging"); await page.keyboard.press("Enter");
  await page.screenshot({ path: `${shots}/1-career-form.png`, fullPage: true });
  await page.getByRole("button", { name: "Add career" }).click();
  await expect(page.getByText("The career is added.")).toBeVisible({ timeout: 30000 });
  const id = (await db.query("select id from public.career_settings where title = $1", [CAREER])).rows[0].id;

  stage = "a student is compared with it at once";
  await learner.goto(`/career-analysis?career=${id}`);
  await expect(learner.locator("#career-detail-title")).toHaveText(CAREER, { timeout: 30000 });
  await expect(learner.getByRole("heading", { name: "Skill by skill" })).toBeVisible();
  await expect(learner.getByRole("link", { name: `Find ${CAREER} jobs` })).toBeVisible();
  await expect(learner.getByRole("link", { name: /Open the .* roadmap/ })).toHaveCount(0);
  await expect(learner.locator(".skill-demand-list > li").first()).toBeVisible({ timeout: 30000 });
  assert.equal(await learner.locator('main a[href*="grc-analyst"]').count(), 0, "accounting skills do not lead to a security roadmap");
  await learner.getByRole("tab", { name: /^Covered/ }).click();
  await expect(learner.locator(".career-topic").filter({ hasText: "Excel" })).toContainText("On your profile");
  await learner.screenshot({ path: `${shots}/2-student-career.png`, fullPage: true });

  stage = "change and hide a built-in career";
  await page.goto("/admin/careers/frontend");
  const first = page.locator("fieldset [role=combobox]").first();
  await expect(first).toHaveText(/Critical/); await choose(first, "optional");
  await expect(page.getByText("Changed, was Critical")).toBeVisible();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved. Career analysis uses it")).toBeVisible({ timeout: 30000 });
  await page.goto("/admin/careers?q=frontend");
  await expect(row(page, "Frontend Developer")).toContainText("changed by an admin");
  await page.getByRole("button", { name: "Hide Frontend Developer" }).click();
  await expect(row(page, "Frontend Developer")).toContainText("Hidden from students", { timeout: 30000 });
  await learner.goto("/career-analysis?career=frontend");
  await expect(learner.locator("#career-detail-title")).not.toHaveText("Frontend Developer");
  assert.deepEqual((await db.query("select hidden, priorities <> '{}' as changed from public.career_settings where id = 'frontend'")).rows[0], { hidden: true, changed: true }, "hiding keeps the changes");

  stage = "add a skill, and find it on the jobs";
  jobId = (await db.query("insert into public.job_postings (id,title,company,initials,location,work_mode,employment_type,skills,description,color,is_fictional,source,external_id,source_url,apply_url,region,fetched_at) values ($1,'Clerk','Test Co','T','Beirut','Not specified','Full-time','{}',$2,'mint',false,'workable',$1,'https://apply.workable.com/j/T','https://apply.workable.com/j/T/apply','lebanon',now()) returning id", [`test-${mark}`, `You work with LDG ${mark} every day.`])).rows[0].id;
  await page.goto("/admin/careers/skills");
  await expect(page.getByRole("link", { name: "Careers & skills", exact: true }).first()).toHaveAttribute("aria-current", "page");
  await page.locator("#skill-0").fill("postgres"); await page.getByRole("button", { name: "Add skill" }).click();
  await expect(page.getByText("already knows this as PostgreSQL")).toBeVisible({ timeout: 30000 });
  await page.locator("#skill-0").fill(SKILL);
  await page.locator("#skill-0-other").fill(`ldg ${mark}`); await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Look in the jobs first" }).click();
  await expect(page.getByText("1 open job mentions it")).toBeVisible({ timeout: 30000 });
  await page.getByRole("button", { name: "Add skill" }).click();
  await expect(page.getByText("Added to 1 open job.")).toBeVisible({ timeout: 30000 });
  assert.deepEqual((await db.query("select skills from public.job_postings where id = $1", [jobId])).rows[0].skills, [SKILL]);
  await expect(row(page, SKILL)).toContainText(`ldg ${mark}`);
  await learner.goto("/account");
  await learner.locator("#account-skills").first().waitFor({ state: "attached" });
  assert.ok((await learner.content()).includes(SKILL), "the profile suggests it");

  stage = "courses";
  await page.goto("/admin/careers/courses");
  await page.getByLabel("Course", { exact: true }).fill(COURSE); await page.getByLabel("Subject").fill("Packaging"); await page.getByLabel("Link", { exact: true }).fill("http://example.com");
  await page.getByRole("button", { name: "Add course" }).click();
  await expect(page.getByText("Paste the full link.")).toBeVisible();
  await page.getByLabel("Link", { exact: true }).fill(LINK); await page.getByRole("button", { name: "Add course" }).click();
  await expect(page.getByText("Added. Students find it")).toBeVisible({ timeout: 30000 });
  await page.goto("/admin/careers/courses?q=Advanced+Data+Structures+Erik");
  await page.getByRole("button", { name: "Hide Advanced Data Structures" }).click();
  await expect(page.getByText("Hidden from students")).toBeVisible({ timeout: 30000 });
  await learner.goto("/learning-roadmap/courses?area=other");
  await expect(learner.getByRole("link", { name: new RegExp(COURSE) })).toHaveAttribute("href", LINK);
  await learner.goto("/learning-roadmap/courses?q=Advanced+Data+Structures+Erik");
  await expect(learner.getByText("No course matches your search.")).toBeVisible();

  stage = "the added course teaches the career's skill";
  await learner.goto(`/career-analysis?career=${id}`);
  await learner.getByRole("tab", { name: /^All/ }).click();
  for (const more of await learner.getByRole("button", { name: /^Show all/ }).all()) await more.click();
  await expect(learner.locator(".career-topic").filter({ hasText: "Packaging" }).first().getByRole("link", { name: /Packaging/ })).toHaveAttribute("href", "/learning-roadmap/courses?q=Packaging");

  stage = "a student is refused everywhere";
  for (const path of ["careers", "careers/new", `careers/${id}`, "careers/skills", "careers/courses"]) { await learner.goto(`/admin/${path}`); await expect(learner.getByRole("heading", { name: /Careers & skills|Add a career|Edit a career/ })).toHaveCount(0); }
  for (const kind of ["careers", "skills", "courses"]) for (const method of ["PUT", "DELETE", "POST"]) assert.equal((await send(learner, method, `taxonomy/${kind}`, { id })).status, 403, `${method} ${kind}`);
  const client = await direct(student);
  for (const [name, values] of [["save_career", { p_id: null, p: {}, p_title: null }], ["delete_career", { p_id: id, p_title: null }], ["career_suggestions", { p_titles: ["devops engineer"] }], ["skill_in_jobs", { p_words: ["Excel"] }], ["save_skill", { p_name: "Mine", p_spellings: [] }], ["delete_skill", { p_name: SKILL, p_everywhere: true }], ["save_course", { p_url: LINK, p: { own: true }, p_title: null }], ["delete_course", { p_url: LINK, p_title: null }]]) assert.equal((await client.rpc(name, values)).error?.code, "42501", name);
  for (const [table, key] of Object.entries(tables)) { assert.ok((await client.from(table).insert({ [key]: "x1" })).error, table); assert.equal((await client.from(table).delete().neq(key, "").select()).data?.length ?? 0, 0, table); }

  stage = "phone and light theme";
  for (const [name, width, theme] of [["phone-dark", 390, "dark"], ["phone-light", 390, "light"], ["light", 1280, "light"], ["dark", 1280, "dark"]]) {
    await page.setViewportSize({ width, height: 900 }); await page.evaluate(theme => localStorage.setItem("careerforge-theme", theme), theme);
    for (const [file, path] of [["careers", "careers"], ["own", `careers/${id}`], ["built-in", "careers/frontend"], ["skills", "careers/skills"], ["courses", "careers/courses"]]) {
      await page.goto(`/admin/${path}`); await expect(page.locator("main")).toHaveCount(1); await page.waitForTimeout(400); await noOverflow(page);
      await page.screenshot({ path: `${shots}/${file}-${name}.png`, fullPage: file !== "built-in" && file !== "careers" });
    }
  }

  stage = "delete, put back and the log";
  await page.goto("/admin/careers/frontend");
  await page.getByRole("button", { name: "Put back to standard" }).click(); await page.getByRole("button", { name: "Put back", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/careers$/, { timeout: 30000 });
  await page.goto("/admin/careers/skills");
  await page.getByRole("button", { name: `Delete ${SKILL}` }).click(); await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(row(page, SKILL)).toHaveCount(0, { timeout: 30000 });
  assert.deepEqual((await db.query("select skills from public.job_postings where id = $1", [jobId])).rows[0].skills, []);
  await page.goto("/admin/log?area=career"); await expect(page.locator("main")).toHaveCount(1);
  for (const text of [`added a career: ${CAREER}`, "Importance of topics: standard → 1 changed", "hid a career: Frontend Developer", "put a career back to its standard: Frontend Developer"]) await expect(page.locator("main")).toContainText(text);
  console.log("Admin careers and skills live test passed.");
} catch (error) {
  console.error(`Admin careers and skills live test failed at: ${stage}`);
  console.error(error.message);
  process.exitCode = 1;
} finally {
  try {
    if (kept) for (const [table, key] of Object.entries(tables)) await db.query(`delete from public.${table} where not (${key} = any($1))`, [kept[table]]);
    if (jobId) await db.query("delete from public.job_postings where id = $1", [jobId]);
    await db.query("delete from public.admin_log where actor_id = $1", [admin.id]);
    await db.query("delete from auth.users where id = any($1::uuid[])", [users.map(user => user.id)]);
    console.log("Temporary accounts, career, skill, course and log lines removed.");
  } catch (error) { console.error("Cleanup failed:", error.message); process.exitCode = 1; }
  await db.end().catch(() => {});
  await browser?.close();
}
