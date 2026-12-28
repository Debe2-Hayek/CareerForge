// Development only. A new, unconfirmed account opens both emailed links in browsers that never saw it before:
// confirm the address, sign in, then set a new password. No email is sent: the one-time tokens are placed in the database.
//   PLAYWRIGHT_BASE_URL=http://localhost:3000 EXPECTED_SUPABASE_PROJECT_REF=<dev ref> node --env-file=.env scripts/verify-email-links-live.mjs
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { liveDb } from "./live-db.mjs";
import { expect } from "./live-expect.mjs";

const baseURL = process.env.PLAYWRIGHT_BASE_URL || "http://localhost:3000";
const expectedRef = process.env.EXPECTED_SUPABASE_PROJECT_REF;
const connection = (process.env.DIRECT_URL || process.env.DATABASE_URL || "").trim();
const shots = "test-results/email-links-live";
const user = { id: randomUUID(), first: `First-${randomUUID()}!`, second: `Second-${randomUUID()}!` };
user.email = `${user.id}@careerforge.invalid`;
let db; let browser; let stage = "setup";

async function token(kind) {
  const value = `pkce_${randomBytes(28).toString("hex")}`;
  const column = kind === "signup" ? "confirmation" : "recovery";
  await db.query(`update auth.users set ${column}_token = $2, ${column}_sent_at = now() where id = $1`, [user.id, value]);
  await db.query("insert into auth.one_time_tokens (id, user_id, token_type, token_hash, relates_to, created_at, updated_at) values ($1, $2, $3, $4, $5, now(), now())", [randomUUID(), user.id, `${column}_token`, value, user.email]);
  return `/email-link#${kind}.${value}`;
}
async function open(path, options) {
  const context = await browser.newContext({ baseURL, viewport: { width: 1280, height: 900 }, ...options });
  const page = await context.newPage();
  await page.goto(path);
  return { context, page };
}
async function signIn(page, password) {
  await page.getByLabel("Email address").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

try {
  if (!expectedRef || !connection) throw new Error("Set EXPECTED_SUPABASE_PROJECT_REF and a database URL.");
  const url = new URL(connection);
  if (!url.hostname.includes(expectedRef) && !decodeURIComponent(url.username).endsWith(`.${expectedRef}`)) throw new Error("DATABASE_PROJECT_MISMATCH");
  if (expectedRef === "gmrribyxcpcmqlqhdwea") throw new Error("Never run this against production.");
  db = liveDb({ connectionString: connection, connectionTimeoutMillis: 15000, statement_timeout: 15000 });
  await db.connect();
  await db.query(`insert into auth.users (id, instance_id, aud, role, email, encrypted_password, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current, phone_change, phone_change_token, reauthentication_token)
    values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, extensions.crypt($3, extensions.gen_salt('bf')),
    '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '', '', '', '', '')`, [user.id, user.email, user.first]);
  await db.query("insert into auth.identities (id, provider_id, user_id, identity_data, provider, created_at, updated_at) values ($1, $2::text, $2::uuid, $3, 'email', now(), now())",
    [randomUUID(), user.id, JSON.stringify({ sub: user.id, email: user.email, email_verified: false })]);
  const confirmed = async () => (await db.query("select email_confirmed_at is not null as yes from auth.users where id = $1", [user.id])).rows[0].yes;
  browser = await chromium.launch({ channel: process.platform === "win32" ? "msedge" : "chromium", headless: true });
  await mkdir(shots, { recursive: true });

  stage = "opening the confirmation link changes nothing yet";
  const link = await token("signup");
  const phone = await open(link, { viewport: { width: 390, height: 844 }, colorScheme: "light" });
  await expect(phone.page.getByRole("button", { name: "Confirm my email" })).toBeEnabled();
  assert.equal(await confirmed(), false, "a mail scanner that opens the link must not use it up");
  await phone.page.screenshot({ path: `${shots}/1-confirm-phone.png` });

  stage = "the button confirms, without signing in";
  await phone.page.getByRole("button", { name: "Confirm my email" }).click();
  await expect(phone.page).toHaveURL(`${baseURL}/login?confirmation=done`);
  await expect(phone.page.getByText("Your email is confirmed. Sign in to start.")).toBeVisible();
  await phone.page.screenshot({ path: `${shots}/2-confirmed-phone.png` });
  assert.equal(await confirmed(), true);
  assert.equal((await phone.context.cookies()).some(cookie => cookie.name.includes("auth-token")), false, "confirming does not sign in");
  await signIn(phone.page, user.first);
  await expect(phone.page).toHaveURL(`${baseURL}/account`);
  await phone.context.close();

  stage = "a used link explains itself";
  const again = await open(link);
  await again.page.getByRole("button", { name: "Confirm my email" }).click();
  await expect(again.page.getByRole("alert").filter({ hasText: "already used" })).toBeVisible();
  await again.page.screenshot({ path: `${shots}/3-used.png` });
  await again.context.close();

  stage = "a reset link works in a new browser";
  const reset = await open(await token("recovery"));
  await reset.page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(reset.page).toHaveURL(`${baseURL}/reset-password`);
  await expect(reset.page.getByText(user.email)).toBeVisible();
  await reset.page.getByLabel("New password", { exact: true }).fill(user.second);
  await reset.page.getByLabel("Confirm new password", { exact: true }).fill(user.second);
  await reset.page.screenshot({ path: `${shots}/4-reset.png` });
  await reset.page.getByRole("button", { name: "Update password" }).click();
  await expect(reset.page.getByText("Your password has been updated.")).toBeVisible();
  await reset.context.close();

  stage = "only the new password works";
  const after = await open("/login");
  await signIn(after.page, user.first);
  await expect(after.page.locator(".form-error[role=alert]")).toBeVisible();
  await signIn(after.page, user.second);
  await expect(after.page).toHaveURL(`${baseURL}/account`);
  await after.context.close();
  console.log("Email links live test passed.");
} catch (error) {
  console.error(`Email links live test failed at: ${stage}`);
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await browser?.close().catch(() => {});
  try { if (db) { await db.query("delete from auth.users where id = $1", [user.id]); console.log("Temporary account removed."); } } catch (error) { console.error("Cleanup failed:", error.message); process.exitCode = 1; }
  await db?.end().catch(() => {});
}
