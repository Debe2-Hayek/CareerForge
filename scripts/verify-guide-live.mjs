// Live check of the guide (the robot, its panel and the six-stop tour) on DEVELOPMENT only, with a temporary student who
// is deleted at the end. No AI is used.
//   PLAYWRIGHT_BASE_URL=http://localhost:3100 EXPECTED_SUPABASE_PROJECT_REF=<dev ref> node --env-file=.env scripts/verify-guide-live.mjs
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { liveDb } from "./live-db.mjs";
import { chromium } from "@playwright/test";
import { expect } from "./live-expect.mjs";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
const expectedRef = process.env.EXPECTED_SUPABASE_PROJECT_REF;
const connection = (process.env.DIRECT_URL || process.env.DATABASE_URL || "").trim();
const shots = "test-results/guide-live";
const user = { id: randomUUID(), password: `Test-${randomUUID()}!` };
user.email = `${user.id}@careerforge.invalid`;
const db = liveDb({ connectionString: connection, connectionTimeoutMillis: 15000, statement_timeout: 15000 });
const pages = ["/account", "/career-analysis", "/learning-roadmap", "/skill-checks", "/documents", "/jobs"];
let browser, state;
let stage = "setup";

async function open(path, { theme = "dark", seen = "seen", ...options } = {}) {
  const context = await browser.newContext({ baseURL, storageState: state, viewport: { width: 1280, height: 800 }, ...options });
  await context.addInitScript(([look, value]) => { localStorage.setItem("careerforge-theme", look); if (value && !localStorage.getItem("careerforge-guide")) localStorage.setItem("careerforge-guide", value); }, [theme, seen]);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(path);
  return { context, page, errors };
}
const robot = page => page.getByRole("button", { name: "Guide", exact: true });
const card = page => page.locator("dialog.guide-tour[data-ready]");
const at = async (page, path) => expect.poll(() => new URL(page.url()).pathname).toBe(path);

/** The bright area is on the screen, and the card is on the screen and not over it. */
async function wellPlaced(page, name) {
  await expect(page.locator(".guide-spot")).toBeVisible();
  await page.waitForTimeout(900);
  const { spot, box, view, wide } = await page.evaluate(() => {
    const rect = selector => { const r = document.querySelector(selector)?.getBoundingClientRect(); return r && { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
    return { spot: rect(".guide-spot"), box: rect(".guide-card"), view: { w: innerWidth, h: innerHeight }, wide: document.documentElement.scrollWidth > innerWidth };
  });
  assert.ok(spot, `${name}: something is highlighted`);
  for (const r of [spot, box]) assert.ok(r.l >= 0 && r.t >= 0 && r.r <= view.w + 1 && r.b <= view.h + 1, `${name}: on the screen ${JSON.stringify(r)}`);
  assert.ok(spot.b - spot.t >= 40, `${name}: the bright area can be seen`);
  assert.ok(spot.r <= box.l + 1 || box.r <= spot.l + 1 || spot.b <= box.t + 1 || box.b <= spot.t + 1, `${name}: the card does not cover it ${JSON.stringify({ spot, box })}`);
  assert.equal(wide, false, `${name}: no sideways scrolling`);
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
  await db.query("insert into auth.identities (id, provider_id, user_id, identity_data, provider, created_at, updated_at) values ($1, $2::text, $2::uuid, $3, 'email', now(), now())",
    [randomUUID(), user.id, JSON.stringify({ sub: user.id, email: user.email, email_verified: true })]);
  await db.query("update public.profiles set full_name = 'Rana Haddad', headline = 'Aspiring backend developer', self_reported_skills = $2 where id = $1", [user.id, ["Python", "SQL"]]);
  browser = await chromium.launch({ channel: process.platform === "win32" ? "msedge" : "chromium", headless: true });
  await mkdir(shots, { recursive: true });
  const first = await browser.newContext({ baseURL });
  const login = await first.newPage();
  await login.goto("/login");
  await expect(robot(login)).toHaveCount(0);
  await login.getByLabel("Email address").fill(user.email);
  await login.getByLabel("Password", { exact: true }).fill(user.password);
  await login.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(login).toHaveURL(`${baseURL}/account`, { timeout: 30000 });
  state = { cookies: (await first.storageState()).cookies, origins: [] };
  await first.close();

  stage = "the tour is offered once and never starts by itself";
  const o = await open("/dashboard", { seen: null });
  await expect(o.page.getByText("New here? I can show you around.")).toBeVisible();
  await expect(o.page.locator("dialog.guide-tour")).toHaveCount(0);
  await o.page.screenshot({ path: `${shots}/offer.png` });
  await o.page.getByRole("button", { name: "No thanks" }).click();
  await o.page.reload();
  await expect(robot(o.page)).toBeVisible();
  await expect(o.page.getByText("New here?")).toHaveCount(0);
  await o.context.close();

  stage = "explain this page, ask, hide and bring back";
  const m = await open("/skill-checks");
  await robot(m.page).click();
  const panel = m.page.getByRole("dialog", { name: "Guide" });
  await expect(panel.getByLabel("Your message")).toBeFocused();
  await expect(panel.getByRole("button", { name: /Show me around/ })).toBeVisible();
  await m.page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(robot(m.page)).toBeFocused();
  await robot(m.page).click();
  await m.page.getByRole("button", { name: "Hide the guide" }).click();
  await expect(robot(m.page)).toHaveCount(0);
  await expect(m.page.getByRole("button", { name: "Undo" })).toBeFocused();
  await m.page.getByRole("button", { name: "Undo" }).click();
  await expect(robot(m.page)).toBeFocused();
  await robot(m.page).click();
  await m.page.getByRole("button", { name: "Hide the guide" }).click();
  const visit = await m.context.newPage(); // a new visit in the same browser
  await visit.goto("/skill-checks");
  await expect(robot(visit)).toBeVisible();
  await visit.close();
  await m.page.reload();
  await expect(robot(m.page)).toHaveCount(0);
  await expect(async () => { await m.page.getByRole("button", { name: /Account menu/ }).click(); await m.page.getByRole("menuitem", { name: "Show the guide" }).click({ timeout: 1500 }); }).toPass();
  await m.page.getByRole("button", { name: "Hide the guide" }).click();
  await m.page.reload();
  await expect(m.page.getByRole("button", { name: "Search pages and actions" })).toBeVisible();
  await expect(robot(m.page)).toHaveCount(0);
  // The shortcut works once the page has started; until then nothing opens.
  await expect(async () => { await m.page.keyboard.press("Control+k"); await expect(m.page.getByRole("combobox")).toBeFocused({ timeout: 1000 }); }).toPass();
  await m.page.keyboard.type("guide");
  await m.page.getByRole("option", { name: /Open the guide/ }).click();
  await panel.getByRole("button", { name: /Explain this page/ }).click();
  await expect(panel).toContainText("Choose the skill you know best", { timeout: 20000 });
  await m.page.goto("/career-assistant");
  await expect(m.page.getByRole("heading").first()).toBeVisible();
  await expect(robot(m.page)).toHaveCount(0);
  await m.context.close();

  stage = "still when the motion switch is off, and when the device asks for less motion";
  for (const reducedMotion of ["no-preference", "reduce"]) {
    const v = await open("/dashboard", { reducedMotion });
    await expect(robot(v.page)).toBeVisible();
    const moving = () => v.page.evaluate(() => document.getAnimations().filter(item => item.playState === "running" && item.effect?.target?.closest?.(".guide-robot")).length);
    if (reducedMotion === "reduce") assert.equal(await moving(), 0);
    else { assert.ok(await moving() > 0); await v.page.getByRole("button", { name: "Pause background animation" }).click(); await expect.poll(moving).toBe(0); }
    await v.context.close();
  }

  stage = "the whole tour, on a computer and on a phone, dark and light";
  await Promise.all([["desktop-dark", { theme: "dark" }], ["phone-light", { theme: "light", viewport: { width: 390, height: 844 } }]].map(async ([name, options]) => {
    const t = await open("/dashboard", options);
    await robot(t.page).click();
    await t.page.getByRole("button", { name: /Show me around/ }).click();
    await expect(card(t.page)).toContainText("Hi, I'm your guide");
    await t.page.getByRole("button", { name: "Start", exact: true }).click();
    for (const [index, path] of pages.entries()) {
      await at(t.page, path);
      await expect(card(t.page)).toContainText(`${index + 1} of 6`);
      await expect(t.page.getByRole("button", { name: index === 5 ? "Finish" : "Next", exact: true })).toBeFocused();
      await wellPlaced(t.page, `${name} ${path}`);
      await t.page.screenshot({ path: `${shots}/${name}-${index + 1}.png` });
      if (index === 2 && name === "desktop-dark") {
        await t.page.getByRole("button", { name: "Back", exact: true }).click();
        await expect(card(t.page)).toContainText("2 of 6");
        await t.page.getByRole("button", { name: "Next", exact: true }).click();
        await expect(card(t.page)).toContainText("3 of 6");
        await t.page.reload();
        await expect(card(t.page)).toContainText("3 of 6");
      }
      await t.page.keyboard.press("Enter");
    }
    await expect(card(t.page)).toContainText("You're ready");
    await t.page.getByRole("button", { name: "Go to my profile" }).click();
    await at(t.page, "/account");
    await expect(t.page.locator("dialog.guide-tour")).toHaveCount(0);
    assert.deepEqual(t.errors, []);
    await t.context.close();
  }));

  stage = "a page that is slow, or that draws its list again, still gets its highlight";
  const slow = await open("/skill-checks");
  await slow.context.addInitScript(() => {
    if (location.pathname !== "/jobs") return;
    sessionStorage.setItem("careerforge-guide-step", "6");
    const late = document.createElement("style");
    late.textContent = '[data-guide="jobs"] { display: none !important; }';
    const add = () => document.documentElement ? document.documentElement.append(late) : setTimeout(add, 5);
    add();
    window.showJobs = () => late.remove();
  });
  await slow.page.goto("/jobs");
  await expect(card(slow.page)).toContainText("6 of 6", { timeout: 3500 });
  await expect(slow.page.locator(".guide-spot")).toHaveCount(0);
  await slow.page.waitForTimeout(5000);
  await slow.page.evaluate(() => window.showJobs());
  await expect(slow.page.locator(".guide-spot")).toBeVisible();
  await wellPlaced(slow.page, "slow /jobs");
  await expect(slow.page.getByRole("button", { name: "Finish", exact: true })).toBeFocused();
  await slow.page.evaluate(() => { const old = document.querySelector('[data-guide="jobs"] > :first-child'); old.replaceWith(old.cloneNode(true)); });
  await slow.page.waitForTimeout(1000);
  await wellPlaced(slow.page, "redrawn /jobs");
  assert.deepEqual(slow.errors, []);
  await slow.context.close();

  stage = "the robot never covers the last button of a page";
  await Promise.all([{ width: 390, height: 844 }, { width: 1280, height: 800 }].map(async viewport => {
    const v = await open("/cv-analysis", { viewport });
    for (const path of ["/cv-analysis", "/features", "/skill-checks", "/academic-planner", "/account", "/account/data", "/account/delete", "/documents"]) {
      await v.page.goto(path);
      await expect(robot(v.page)).toBeVisible();
      await v.page.waitForTimeout(500);
      const covered = await v.page.evaluate(() => {
        scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
        const r = document.querySelector(".guide-button").getBoundingClientRect();
        return [...document.querySelectorAll("main a, main button, main input, main select, main textarea")].filter(item => !item.closest(".guide") && !item.classList.contains("sr-only")).filter(item => {
          const q = item.getBoundingClientRect();
          return Math.min(q.right, r.right) - Math.max(q.left, r.left) > 6 && Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top) > 6;
        }).map(item => item.innerText || item.ariaLabel || item.name);
      });
      if (["/cv-analysis", "/features"].includes(path)) await v.page.screenshot({ path: `${shots}/end-${viewport.width}${path.replace("/", "-")}.png` });
      assert.deepEqual(covered, [], `${viewport.width} ${path}`);
    }
    await v.context.close();
  }));

  stage = "leaving the tour: Escape, the Back button of the browser, and unsaved profile changes";
  const l = await open("/skill-checks");
  const begin = async () => { await robot(l.page).click(); await l.page.getByRole("button", { name: /Show me around/ }).click(); await expect(card(l.page)).toBeVisible(); };
  await begin();
  await l.page.keyboard.press("Escape");
  await expect(l.page.locator("dialog.guide-tour")).toHaveCount(0);
  await expect(robot(l.page)).toBeFocused();
  await begin();
  await l.page.getByRole("button", { name: "Start", exact: true }).click();
  await at(l.page, "/account");
  await expect(card(l.page)).toContainText("1 of 6");
  await l.page.goBack();
  await at(l.page, "/skill-checks");
  await expect(l.page.locator("dialog.guide-tour, .guide-dim")).toHaveCount(0);
  await l.page.goto("/account");
  await l.page.locator("#account-name").fill("Rana H.");
  await begin();
  await l.page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(card(l.page)).toContainText("1 of 6");
  l.page.once("dialog", dialog => dialog.dismiss());
  await l.page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(card(l.page)).toContainText("1 of 6");
  await at(l.page, "/account");
  assert.equal(await l.page.locator("#account-name").inputValue(), "Rana H.", "nothing typed is lost");
  await l.context.close();
  console.log("Guide live test passed.");
} catch (error) {
  console.error(`Guide live test failed at: ${stage}`);
  console.error(error.message);
  process.exitCode = 1;
} finally {
  try { await db.query("delete from auth.users where id = $1", [user.id]); console.log("Temporary account and its data removed."); }
  catch (error) { console.error("Cleanup failed:", error.message); process.exitCode = 1; }
  await db.end().catch(() => {});
  await browser?.close();
}
