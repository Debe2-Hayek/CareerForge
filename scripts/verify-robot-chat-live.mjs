// Live check of the robot's chat on DEVELOPMENT only, with a temporary student who is deleted at the end (test AI only).
// It explains every page, finds every part it can point at, answers without AI, asks back, does tasks after Confirm, undoes them.
//   AI_FAKE=1 server; PLAYWRIGHT_BASE_URL=http://localhost:3000 EXPECTED_SUPABASE_PROJECT_REF=<dev ref> node --env-file=.env --import tsx scripts/verify-robot-chat-live.mjs
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { liveDb } from "./live-db.mjs";
import { expect } from "./live-expect.mjs";
import { helpPages } from "../src/lib/help/pages.ts";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000", expectedRef = process.env.EXPECTED_SUPABASE_PROJECT_REF;
const connection = (process.env.DIRECT_URL || process.env.DATABASE_URL || "").trim(), shots = "test-results/robot-chat-live";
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
const aiRuns = async () => Number((await one("select count(*) from public.ai_runs where user_id = $1", user.id))[0].count);
const skills = async () => (await one("select self_reported_skills as s from public.profiles where id = $1", user.id))[0].s;

const shownSkills = page => page.getByRole("list", { name: /^Your skills/ }).getByRole("listitem");
let later = [];
/** Points at every part of these pages. "hidden": the page says when the part can be seen. */
async function point(pagesLeft, all = false) {
  const found = [], hidden = [], lost = [];
  await Promise.all([1, 2].map(async () => {
    const v = await open("/dashboard");
    for (let item; (item = pagesLeft.shift());) {
      const [path, help] = item, address = path === "/applications/:id" ? "/applications/1" : path.replace(":id", "frontend");
      if (address === "/career-assistant") await v.page.goto(address); else await v.page.goto(address);
      for (const part of help.parts) {
        await v.page.evaluate(id => { sessionStorage.setItem("careerforge-point", id); window.dispatchEvent(new Event("careerforge-point")); }, part.id);
        if (address === "/career-assistant") continue; // the robot is not on this page; its parts are checked below
        const shown = await v.page.locator(".guide-ring, .guide-here.is-note").first().waitFor({ timeout: 12000 }).then(() => v.page.locator(".guide-ring").count(), () => 0);
        (shown ? found : part.when ? hidden : lost).push(`${address} ${part.id}`);
        if (shown) await v.page.keyboard.press("Escape"); else await v.page.locator(".guide-here.is-note button").click({ timeout: 1500 }).catch(() => {});
        await expect(v.page.locator(".guide-ring, .guide-here")).toHaveCount(0);
      }
    }
    assert.deepEqual(v.errors, []);
    await v.context.close();
  }));
  console.log(`parts found: ${found.length}; visible only later: ${hidden.length} (${hidden.join(", ")}); lost: ${lost.length} (${lost.join(", ")})`);
  assert.deepEqual(lost, []);
  if (all) assert.deepEqual(hidden, []);
  return { hidden };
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

  // Three lanes at the same time; they do not touch the same data.
  async function talkAndTasks() {
  let stage = "";
  try {
  stage = "it never opens by itself, explains the open page, and points at the exact place";
  const a = await open("/skill-checks");
  await expect(robot(a.page)).toBeVisible();
  await expect(panel(a.page)).toHaveCount(0);
  await openChat(a.page);
  await a.page.screenshot({ path: `${shots}/hello-dark.png` });
  await panel(a.page).getByRole("button", { name: /Explain this page/ }).click();
  await expect(last(a.page)).toContainText("Where to start");
  await expect(last(a.page)).toContainText("Another skill");
  await a.page.screenshot({ path: `${shots}/page-dark.png` });
  await last(a.page).getByRole("link", { name: /Show me: Another skill/ }).click();
  await expect(a.page.locator(".guide-ring")).toBeVisible();
  await expect(panel(a.page)).toHaveCount(0);
  await a.page.screenshot({ path: `${shots}/ring-dark.png` });
  await a.page.keyboard.press("Escape");
  await expect(a.page.locator(".guide-ring")).toHaveCount(0);

  stage = "site questions are answered at once and without AI, also from another page";
  await openChat(a.page);
  await expect(last(a.page)).toContainText("Where to start"); // the talk is still there
  await expect(await ask(a.page, "how do i download my cv as pdf")).toContainText("Save as PDF");
  await last(a.page).getByRole("link", { name: /Show me/ }).click();
  await expect(a.page).toHaveURL(`${baseURL}/documents`, { timeout: 40000 });
  await expect(a.page.locator(".guide-ring")).toBeVisible({ timeout: 15000 });
  await a.page.locator(".guide-ring").evaluate(async ring => { await new Promise(done => setTimeout(done, 700)); const r = ring.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight + 2 || r.width < 20) throw new Error(`ring ${JSON.stringify(r)}`); });
  await a.page.screenshot({ path: `${shots}/ring-documents.png` });
  assert.equal(await aiRuns(), 0, "no AI was used");

  stage = "an unclear question is asked back, and the AI is always one press away";
  await a.page.keyboard.press("Escape");
  await openChat(a.page);
  await expect(await ask(a.page, "how do i print my resume")).toContainText("mean");
  await a.page.screenshot({ path: `${shots}/choose.png` });
  await last(a.page).getByRole("button", { name: /ask the AI/ }).click();
  await expect(last(a.page)).toContainText("Test AI: you asked", { timeout: 40000 });
  assert.equal(await aiRuns(), 1);
  assert.equal(await panel(a.page).locator(".robot-turn.from-user").last().innerText().then(text => text.includes("print my resume")), true, "the question is not repeated");
  await a.page.reload();
  await expect(last(a.page)).toContainText("Test AI: you asked", { timeout: 20000 });
  const [chat] = await one("select messages from public.assistant_chats where user_id = $1 order by jsonb_array_length(messages) desc", user.id);
  assert.ok(chat.messages.length >= 6, "saved to the account like every chat");
  assert.deepEqual(a.errors, []);
  await a.context.close();

  stage = "a change is saved only after Confirm, shows on the open page, and Undo brings everything back";
  const t = await open("/account");
  await openChat(t.page);
  await expect(await ask(t.page, "add React and SQL to my skills")).toContainText("Add React to your skills");
  assert.deepEqual(await skills(), ["HTML", "CSS"], "nothing before Confirm");
  await t.page.screenshot({ path: `${shots}/confirm.png` });
  await last(t.page).getByRole("button", { name: "Confirm" }).click();
  await expect(last(t.page)).toContainText("Done.", { timeout: 20000 });
  assert.deepEqual(await skills(), ["HTML", "CSS", "React", "SQL"]);
  await expect(shownSkills(t.page)).toContainText([/HTML/, /CSS/, /React/, /SQL/]);
  await last(t.page).getByRole("button", { name: "Undo" }).click();
  await expect(last(t.page)).toContainText("Undone", { timeout: 20000 });
  assert.deepEqual(await skills(), ["HTML", "CSS"]);
  await expect(shownSkills(t.page)).toHaveCount(2);
  await expect(await ask(t.page, "add Python to my skills")).toContainText("Add Python");
  await last(t.page).getByRole("button", { name: "Not now" }).click();
  await expect(last(t.page)).toContainText("Nothing was changed");
  await t.page.getByLabel(/^Your headline/).fill("Edited and not saved");
  await expect(await ask(t.page, "add Git to my skills")).toContainText("Add Git");
  await last(t.page).getByRole("button", { name: "Confirm" }).click();
  await expect(last(t.page)).toContainText("unsaved changes on this page", { timeout: 20000 });
  await expect(t.page.getByLabel(/^Your headline/)).toHaveValue("Edited and not saved");
  assert.deepEqual(await skills(), ["HTML", "CSS"]);
  await t.page.getByRole("button", { name: "Discard" }).click();

  stage = "roadmaps, topics and jobs";
  await expect(await ask(t.page, "start the frontend roadmap")).toContainText("Start the Frontend Developer roadmap");
  await last(t.page).getByRole("button", { name: "Confirm" }).click();
  await expect(last(t.page)).toContainText("Done.", { timeout: 20000 });
  await t.page.goto("/learning-roadmap/frontend");
  await expect(last(t.page).getByRole("button", { name: "Undo" })).toBeVisible({ timeout: 20000 }); // still there on another page
  await expect(await ask(t.page, "mark HTTP as done")).toContainText("Mark HTTP as done in Frontend Developer");
  await last(t.page).getByRole("button", { name: "Confirm" }).click();
  await expect(last(t.page)).toContainText("Done.", { timeout: 20000 });
  await expect(t.page.getByRole("button", { name: /^HTTP/ }).first()).toContainText(/Done/i);
  await panel(t.page).getByRole("button", { name: "Undo" }).first().click();
  await expect(panel(t.page)).toContainText("You already made progress on this roadmap", { timeout: 20000 });
  assert.equal((await one("select item_id from public.learning_progress where user_id = $1", user.id)).length, 1, "undo never deletes progress");
  await last(t.page).getByRole("button", { name: "Undo" }).click();
  await expect(last(t.page)).toContainText("Undone", { timeout: 20000 });
  assert.equal((await one("select item_id from public.learning_progress where user_id = $1", user.id)).length, 0);
  await ask(t.page, "find developer jobs");
  const cards = last(t.page).locator(".found-jobs li");
  assert.ok(await cards.count() > 0, "there are jobs in the development catalogue");
  await t.page.screenshot({ path: `${shots}/jobs-dark.png` });
  await cards.first().getByRole("button", { name: /^Save/ }).click();
  await expect(cards.first().getByRole("button", { name: /^Saved/ })).toBeVisible({ timeout: 20000 });
  assert.equal((await one("select status from public.saved_jobs where user_id = $1", user.id))[0].status, "Saved");
  if (await cards.count() > 1) { await expect(await ask(t.page, "save the second one")).toContainText("Save "); await last(t.page).getByRole("button", { name: "Confirm" }).click(); await expect(last(t.page)).toContainText("Done.", { timeout: 20000 }); assert.equal((await one("select 1 from public.saved_jobs where user_id = $1", user.id)).length, 2); }
  await expect(await ask(t.page, "what am I missing?")).toContainText("Learn these first");
  await expect(await ask(t.page, "what should I do next?")).toContainText("Overview");
  for (const [text, reply] of [["delete my account", "can't do this for you"], ["change my password", "can't change a password"], ["mark my skill as verified", "neither can I"], ["publish my portfolio", "last press is always yours"]]) { const answer = await ask(t.page, text); await expect(answer).toContainText(reply); await expect(answer.locator(".task-card")).toHaveCount(0); }
  assert.equal(await aiRuns(), 1, "tasks and site answers use no AI");
  assert.deepEqual(t.errors, []);
  await t.context.close();

  } catch (error) { console.error(`Failed at: ${stage}`); throw error; }
  }
  async function everyPart() {
  let stage = "";
  try {
  stage = "every part of every page can be found and pointed at, or says when it can be seen";
  const { hidden } = await point(Object.entries(helpPages));
  later = hidden;

  } catch (error) { console.error(`Failed at: ${stage}`); throw error; }
  }
  async function looks() {
  let stage = "";
  try {
  stage = "phone, light theme, keyboard and accessibility";
  for (const [name, options] of [["phone-light", { theme: "light", ...phone }], ["phone-dark", phone], ["desktop-light", { theme: "light" }]]) {
    const v = await open("/jobs", options);
    await openChat(v.page);
    await v.page.waitForTimeout(400);
    await v.page.screenshot({ path: `${shots}/${name}-hello.png` });
    await ask(v.page, "add Figma to my skills and start the UX designer roadmap");
    await v.page.screenshot({ path: `${shots}/${name}-confirm.png` });
    await expect(await ask(v.page, "what is this page?")).toContainText("Where to start");
    await v.page.waitForTimeout(500);
    await v.page.screenshot({ path: `${shots}/${name}-page.png` });
    assert.deepEqual(await violations(v.page), [], name);
    const box = await panel(v.page).boundingBox(), size = v.page.viewportSize();
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= size.width + 1, `${name}: ${JSON.stringify(box)}`);
    await last(v.page).getByRole("link", { name: /Show me: What are you looking for/ }).click();
    await expect(v.page.locator(".guide-ring")).toBeVisible();
    await v.page.waitForTimeout(500);
    await v.page.screenshot({ path: `${shots}/${name}-ring.png` });
    assert.equal(await v.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${name}: no sideways scrolling`);
    assert.deepEqual(v.errors, []);
    await v.context.close();
  }

  } catch (error) { console.error(`Failed at: ${stage}`); throw error; }
  }
  stage = "three lanes";
  const lanes = await Promise.allSettled([talkAndTasks(), everyPart(), looks()]), broken = lanes.find(item => item.status === "rejected");
  if (broken) throw broken.reason;

  stage = "with a plan, a CV and a saved job, the parts that were hidden can be pointed at too";
  await db.query("insert into public.degree_plans (user_id, program, required_credits) values ($1, 'BS Computer Science', 30)", [user.id]);
  await db.query("insert into public.plan_courses (user_id, code, name, credits, status, requires) values ($1, 'CS101', 'Introduction to Programming', 3, 'passed', '{}'), ($1, 'CS320', 'Database Systems', 3, 'planned', '{CS101}')", [user.id]);
  await db.query("insert into public.saved_jobs (user_id, job_id) select $1, id from public.job_postings where is_active and not is_fictional limit 1 on conflict do nothing", [user.id]);
  await db.query("update public.saved_jobs set status = 'Applied' where user_id = $1", [user.id]);
  await db.query("insert into public.portfolio_sites (user_id, draft, updated_at) values ($1, $2, now() - interval '1 day')", [user.id, JSON.stringify({ notes: "", theme: "indigo", custom: null, mode: "dark", photo: null, cvPhoto: true, cvStyle: "bullet", data: { name: "Rana Haddad", role: "Frontend Developer", summary: "A summary", email: "rana@example.invalid", phone: "", linkedin: "", github: "", website: "", location: "Beirut", experience: [], activities: [], education: [], skills: ["CSS"], languages: ["Arabic"], projects: [] } })]);
  const pagesLater = new Set(later.map(item => item.split(" ")[0]));
  await point(Object.entries(helpPages).filter(([path]) => pagesLater.has(path)).map(([path, help]) => [path, { ...help, parts: help.parts.filter(part => later.includes(`${path} ${part.id}`)) }]), true);

  stage = "the assistant's page answers the same way; signing out forgets the talk";
  const s = await open("/career-assistant");
  await expect(async () => { await s.page.getByLabel("Your message").fill("How do I get a skill verified?"); await s.page.getByRole("button", { name: "Send" }).click({ timeout: 1500 }); }).toPass();
  await expect(s.page.locator(".assistant-message.from-assistant:not(.typing)").last()).toContainText("five questions, four right");
  await s.page.screenshot({ path: `${shots}/assistant-page.png` });
  await s.page.getByRole("link", { name: /Show me/ }).click();
  await expect(s.page).toHaveURL(`${baseURL}/skill-checks`, { timeout: 40000 });
  await expect(s.page.locator(".guide-ring")).toBeVisible({ timeout: 15000 });
  await s.page.keyboard.press("Escape");
  await openChat(s.page);
  await ask(s.page, "Is it free?");
  await s.page.getByRole("button", { name: /Account menu/ }).click();
  await s.page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(s.page).toHaveURL(`${baseURL}/login`, { timeout: 30000 });
  assert.equal(await s.page.evaluate(() => sessionStorage.getItem("careerforge-robot-chat")), null);
  await s.context.close();
  console.log("Robot chat: page help, highlights, answers without AI, asking back, tasks with Confirm and Undo, themes, phone and accessibility passed.");
} catch (error) {
  console.error(`Failed at: ${stage}`);
  for (const context of browser?.contexts() ?? []) for (const page of context.pages()) await page.screenshot({ path: `${shots}/failed.png` }).catch(() => {});
  throw error;
} finally {
  await browser?.close();
  await db.query("delete from auth.users where id = $1", [user.id]).catch(() => {});
  await db.end().catch(() => {});
}
