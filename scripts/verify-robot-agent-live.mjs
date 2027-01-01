// Live check of what the robot can do as an agent, on DEVELOPMENT only, with a temporary student who is deleted at the end (test AI only):
// fills in profile fields, asks for empty ones, adds and takes back records, follows the tracker, plans a career, and opens saved chats.
//   AI_FAKE=1 server; PLAYWRIGHT_BASE_URL=http://localhost:3000 EXPECTED_SUPABASE_PROJECT_REF=<dev ref> node --env-file=.env scripts/verify-robot-agent-live.mjs
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { liveDb } from "./live-db.mjs";
import { expect } from "./live-expect.mjs";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000", expectedRef = process.env.EXPECTED_SUPABASE_PROJECT_REF;
const connection = (process.env.DIRECT_URL || process.env.DATABASE_URL || "").trim(), shots = "test-results/robot-agent-live";
const user = { id: randomUUID(), password: `Test-${randomUUID()}!` };
user.email = `${user.id}@careerforge.invalid`;
const db = liveDb({ connectionString: connection, connectionTimeoutMillis: 15000, statement_timeout: 15000 });
const axe = readFileSync("node_modules/axe-core/axe.min.js", "utf8");
const violations = async page => { await page.evaluate(axe); return page.evaluate(() => window.axe.run(document.querySelector(".guide"), { runOnly: ["wcag2a", "wcag2aa"] }).then(result => result.violations.map(item => `${item.id} ${item.nodes[0].html.slice(0, 160)} ${item.nodes[0].failureSummary?.slice(0, 200)}`))); };
let browser, state, stage = "setup";
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
async function open(path, { theme = "dark", ...options } = {}) {
  const context = await browser.newContext({ baseURL, storageState: state, viewport: { width: 1280, height: 850 }, ...options });
  await context.addInitScript(look => { localStorage.setItem("careerforge-theme", look); if (!localStorage.getItem("careerforge-guide")) localStorage.setItem("careerforge-guide", "seen"); }, theme);
  const page = await context.newPage(), errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(path);
  return { context, page, errors };
}
const robot = page => page.getByRole("button", { name: "Guide", exact: true }), panel = page => page.getByRole("dialog", { name: "Guide" });
const turns = page => panel(page).locator(".robot-turn.from-assistant:not(.chat-dots)"), last = page => turns(page).last();
async function openChat(page) { await expect(async () => { if (!await panel(page).isVisible()) await robot(page).click(); await expect(panel(page)).toBeVisible({ timeout: 1500 }); }).toPass(); }
async function ask(page, text) { const before = await turns(page).count(); await panel(page).getByLabel("Your message").fill(text); await panel(page).getByRole("button", { name: "Send" }).click(); await expect(turns(page)).toHaveCount(before + 1, { timeout: 40000 }); return last(page); }
const one = async (sql, ...values) => (await db.query(sql, values)).rows;

const profile = async () => (await one("select full_name, headline, location, bio, education_summary, project_summary, self_reported_skills from public.profiles where id = $1", user.id))[0];
const confirm = async page => { await last(page).getByRole("button", { name: "Confirm" }).click(); await expect(last(page)).toContainText("Done.", { timeout: 20000 }); };
const undo = async page => { await last(page).getByRole("button", { name: "Undo" }).click(); await expect(last(page)).toContainText("Undone", { timeout: 20000 }); };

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
  await db.query("insert into auth.identities (id, provider_id, user_id, identity_data, provider, created_at, updated_at) values ($1, $2::text, $2::uuid, $3, 'email', now(), now())", [randomUUID(), user.id, JSON.stringify({ sub: user.id, email: user.email, email_verified: true })]);
  await db.query("update public.profiles set full_name = 'Rana Haddad', headline = 'Aspiring frontend developer', self_reported_skills = $2 where id = $1", [user.id, ["HTML", "CSS"]]);
  browser = await chromium.launch({ channel: process.platform === "win32" ? "msedge" : "chromium", headless: true });
  await mkdir(shots, { recursive: true });
  const first = await browser.newContext({ baseURL }), login = await first.newPage();
  await login.goto("/login");
  await login.getByLabel("Email address").fill(user.email);
  await login.getByLabel("Password", { exact: true }).fill(user.password);
  await login.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(login).toHaveURL(`${baseURL}/account`, { timeout: 30000 });
  state = { cookies: (await first.storageState()).cookies, origins: [] };
  await first.close();

  async function fields() {
    let at = "";
    try {
      at = "one field: the old words beside the new ones, corrected before saving, and undone";
      const v = await open("/account");
      await openChat(v.page);
      await v.page.screenshot({ path: `${shots}/hello-dark.png` });
      await ask(v.page, "change my headline to Junior web developper");
      await expect(last(v.page).locator(".task-change")).toContainText("Aspiring frontend developer");
      await last(v.page).getByRole("button", { name: /^Edit/ }).click();
      await last(v.page).getByLabel("Your headline").fill("");
      await expect(last(v.page).getByRole("button", { name: "Confirm" })).toBeDisabled();
      await last(v.page).getByLabel("Your headline").fill("Junior web developer");
      await v.page.screenshot({ path: `${shots}/edit-dark.png` });
      assert.equal((await profile()).headline, "Aspiring frontend developer", "nothing before Confirm");
      await last(v.page).getByLabel("Your headline").press("Enter");
      await expect(last(v.page).getByRole("button", { name: "Confirm" })).toBeFocused();
      await confirm(v.page);
      assert.equal((await profile()).headline, "Junior web developer");
      await expect(v.page.getByLabel(/^Your headline/).first()).toHaveValue("Junior web developer");
      await undo(v.page);
      assert.equal((await profile()).headline, "Aspiring frontend developer");

      at = "several wishes at once, and one can be left out";
      await ask(v.page, "change my city to Tripoli and add Git to my skills");
      await last(v.page).getByRole("button", { name: /Leave out: Add Git/ }).click();
      await confirm(v.page);
      const now = await profile();
      assert.equal(now.location, "Tripoli"); assert.deepEqual(now.self_reported_skills, ["HTML", "CSS"]);

      at = "the AI writes a headline; an invented one never reaches the student";
      await ask(v.page, "write a better headline");
      await expect(last(v.page).locator(".task-change [data-new]")).toContainText("building with HTML and CSS");
      await last(v.page).getByRole("button", { name: "Not now" }).click();
      await expect(await ask(v.page, "write a better headline about kubernetes")).toContainText("said things your profile does not");
      assert.equal(await last(v.page).locator(".task-card").count(), 0);

      at = "a better profile: advice from the profile's own score, and a text to confirm";
      await ask(v.page, "make my profile better");
      await expect(last(v.page)).toContainText(/Your profile is at \d+%/); await expect(last(v.page)).toContainText("add 1 more that you have really used");
      await expect(last(v.page).locator(".task-change [data-new]")).toContainText("building with HTML and CSS");
      const said = Number(/at (\d+)%/.exec(await last(v.page).innerText())[1]);
      assert.ok((await v.page.locator("main").innerText()).includes(`${said}%`), `the profile page shows the same score, ${said}%`);
      await v.page.screenshot({ path: `${shots}/better-dark.png` });
      await confirm(v.page); assert.match((await profile()).headline, /building with HTML and CSS/);
      await undo(v.page); assert.equal((await profile()).headline, "Aspiring frontend developer");

      at = "words changed elsewhere are never overwritten";
      await ask(v.page, "change my about me to I like clear and simple websites.");
      await db.query("update public.profiles set bio = 'Written on another device' where id = $1", [user.id]);
      await last(v.page).getByRole("button", { name: "Confirm" }).click();
      await expect(last(v.page)).toContainText("changed in the meantime", { timeout: 20000 });
      assert.equal((await profile()).bio, "Written on another device");

      at = "the guided way";
      await expect(await ask(v.page, "fill my profile with me")).toContainText("What do you study");
      await expect(await ask(v.page, "BS Computer Science, 2026")).toContainText("Describe one project");
      await confirm(v.page);
      assert.equal((await profile()).education_summary, "BS Computer Science, 2026");
      await expect(await ask(v.page, "skip")).toContainText("Which skills have you really used?");
      await ask(v.page, "Python, SQL");
      await confirm(v.page);
      assert.deepEqual((await profile()).self_reported_skills, ["HTML", "CSS", "Python", "SQL"]);
      await ask(v.page, "remove Python from my skills");
      await confirm(v.page); assert.deepEqual((await profile()).self_reported_skills, ["HTML", "CSS", "SQL"]);
      await undo(v.page); assert.deepEqual((await profile()).self_reported_skills, ["HTML", "CSS", "Python", "SQL"], "back in its place");
      assert.deepEqual(v.errors, []);
      await v.context.close();
    } catch (error) { console.error(`Failed at: ${at}`); throw error; }
  }
  async function recordsAndJobs() {
    let at = "";
    try {
      at = "a job with its months, corrected, saved, shown on the open page and taken back";
      const v = await open("/account/history");
      await openChat(v.page);
      await ask(v.page, "add my job as a barista at Cafe Younes from June 2023");
      await last(v.page).getByRole("button", { name: /^Edit/ }).click();
      await last(v.page).getByLabel("End month").fill("2022-01");
      await expect(last(v.page)).toContainText("The end is before the start");
      await last(v.page).getByLabel("End month").fill("2024-08");
      await v.page.screenshot({ path: `${shots}/record-dark.png` });
      await last(v.page).getByRole("button", { name: /^Done editing/ }).click();
      await confirm(v.page);
      const [record] = await one("select role, company, start_date::text, end_date::text from public.experience_records where user_id = $1", user.id);
      assert.deepEqual(record, { role: "Barista", company: "Cafe Younes", start_date: "2023-06-01", end_date: "2024-08-01" });
      await expect(v.page.locator("main")).toContainText("Cafe Younes", { timeout: 20000 });
      await expect(await ask(v.page, "add my job as a barista at Cafe Younes")).toContainText("already on your profile");
      await panel(v.page).getByRole("button", { name: "Undo" }).first().click();
      await expect(panel(v.page).locator(".task-card").first()).toContainText("Undone", { timeout: 20000 });
      assert.equal((await one("select 1 from public.experience_records where user_id = $1", user.id)).length, 0);

      at = "the tracker, preparing for a job and a career plan";
      const [job] = await one("select id, title, company from public.job_postings where is_active and company ~ '^[A-Za-z ]+$' and title ~ '^[A-Za-z ]+$' order by id limit 1");
      await db.query("insert into public.saved_jobs (user_id, job_id) values ($1, $2)", [user.id, job.id]);
      await ask(v.page, `I got an interview at ${job.company}`);
      await expect(last(v.page)).toContainText("as Interview");
      await confirm(v.page);
      const status = async () => (await one("select status from public.saved_jobs where user_id = $1 and job_id = $2", user.id, job.id))[0].status;
      assert.equal(await status(), "Interview");
      await undo(v.page); assert.equal(await status(), "Saved");
      await ask(v.page, "help me become a data analyst");
      await expect(last(v.page)).toContainText("Your plan to become a Data Analyst");
      await expect(last(v.page)).toContainText("Start the Data Analyst roadmap");
      await v.page.screenshot({ path: `${shots}/plan-dark.png` });
      await ask(v.page, `prepare me for the ${job.company} job`);
      await expect(last(v.page)).toContainText("you match");
      await v.page.screenshot({ path: `${shots}/prepare-dark.png` });
      await last(v.page).getByRole("link", { name: "Write my CV text and letter" }).click();
      await expect(v.page).toHaveURL(new RegExp(`/application-agent\\?job=${job.id}`), { timeout: 40000 });
      await expect(v.page.locator("main")).toContainText(job.title);
      assert.deepEqual(v.errors, []);
      await v.context.close();
    } catch (error) { console.error(`Failed at: ${at}`); throw error; }
  }
  /** Saved chats, phone, light theme and accessibility. */
  async function chatsAndLooks() {
    let at = "";
    try {
      for (const [name, options] of [["phone-light", { theme: "light", ...phone }], ["phone-dark", phone], ["desktop-light", { theme: "light" }]]) {
        at = `saved chats and looks: ${name}`;
        const v = await open("/jobs", options), first = `add Figma to my skills please (${name})`;
        await openChat(v.page);
        await v.page.waitForTimeout(300);
        await v.page.screenshot({ path: `${shots}/${name}-hello.png` });
        await ask(v.page, "change my headline to Designer who codes");
        await v.page.screenshot({ path: `${shots}/${name}-change.png` });
        assert.deepEqual(await violations(v.page), [], `${name}: change`);
        await last(v.page).getByRole("button", { name: /^Edit/ }).click();
        assert.deepEqual(await violations(v.page), [], `${name}: edit`);
        await panel(v.page).getByRole("button", { name: "Start a new chat" }).click();
        await ask(v.page, first);
        await panel(v.page).getByRole("button", { name: "Past chats" }).click();
        await expect(panel(v.page).getByRole("button", { name: first, exact: true })).toBeVisible({ timeout: 20000 });
        await v.page.screenshot({ path: `${shots}/${name}-chats.png` });
        assert.deepEqual(await violations(v.page), [], `${name}: chats`);
        await panel(v.page).getByRole("button", { name: "change my headline to Designer who codes", exact: true }).first().click();
        await expect(last(v.page)).toContainText('Prepared: Change your headline: "Designer who codes"', { timeout: 20000 });
        await expect(await ask(v.page, "is it free?")).toContainText("free");
        await expect(await ask(v.page, "make my profile better")).toContainText("Your profile is at");
        await v.page.screenshot({ path: `${shots}/${name}-better.png` });
        assert.deepEqual(await violations(v.page), [], `${name}: better profile`);
        await panel(v.page).getByRole("button", { name: "Past chats" }).click();
        await panel(v.page).getByRole("button", { name: `Delete chat: ${first}` }).click();
        await panel(v.page).getByRole("button", { name: "Delete", exact: true }).click();
        await expect(panel(v.page).getByText("Delete this chat?")).toHaveCount(0, { timeout: 20000 });
        await expect(panel(v.page).getByRole("button", { name: first, exact: true })).toHaveCount(0, { timeout: 20000 });
        const chats = await one("select title, jsonb_array_length(messages) as n from public.assistant_chats where user_id = $1", user.id);
        assert.ok(!chats.some(chat => chat.title === first) && chats.some(chat => chat.n >= 4), `${name}: ${JSON.stringify(chats)}`);
        assert.equal(await v.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${name}: no sideways scrolling`);
        assert.deepEqual(v.errors, []);
        await v.context.close();
      }
    } catch (error) { console.error(`Failed at: ${at}`); throw error; }
  }
  stage = "two lanes";
  // Two at a time: the last lane reads chats and never confirms, so it cannot disturb the profile checks.
  const lanes = await Promise.allSettled([fields(), recordsAndJobs().then(chatsAndLooks)]), broken = lanes.find(item => item.status === "rejected");
  if (broken) throw broken.reason;
  console.log("Robot agent: fields, guided filling, AI text check, records, tracker, plan, preparing for a job, saved chats, themes, phone and accessibility passed.");
} catch (error) {
  console.error(`Failed at: ${stage}`);
  for (const context of browser?.contexts() ?? []) for (const page of context.pages()) await page.screenshot({ path: `${shots}/failed.png` }).catch(() => {});
  throw error;
} finally {
  await browser?.close();
  await db.query("delete from auth.users where id = $1", [user.id]).catch(() => {});
  await db.end().catch(() => {});
}
