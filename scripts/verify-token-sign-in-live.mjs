// Live check of token sign-in (for the phone app) on DEVELOPMENT only. It talks to the API the way an app does: no browser, no cookies.
// Two temporary students are created and deleted again.
//   PLAYWRIGHT_BASE_URL=http://localhost:3000 EXPECTED_SUPABASE_PROJECT_REF=<dev ref> node --env-file=.env scripts/verify-token-sign-in-live.mjs
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { liveDb } from "./live-db.mjs";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
const expectedRef = process.env.EXPECTED_SUPABASE_PROJECT_REF;
const connection = (process.env.DIRECT_URL || process.env.DATABASE_URL || "").trim();
const make = name => { const id = randomUUID(); return { id, name, email: `${id}@careerforge.invalid`, password: `Test-${randomUUID()}!` }; };
const [rana, omar] = [make("Rana Haddad"), make("Omar Saad")], users = [rana, omar];
const db = liveDb({ connectionString: connection, connectionTimeoutMillis: 15000, statement_timeout: 30000 });
let stage = "setup";

/** One request as an app sends it. Every answer must be private and must never set a cookie. */
async function call(path, { token, cookie, method = "GET", body, headers = {} } = {}) {
  const response = await fetch(`${baseURL}/api/v1${path}`, {
    method, redirect: "manual", signal: AbortSignal.timeout(60000), body: body === undefined ? undefined : JSON.stringify(body),
    headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...(token === undefined ? {} : { Authorization: `Bearer ${token}` }), ...(cookie ? { Cookie: cookie } : {}), ...headers }
  });
  const text = await response.text();
  assert.match(response.headers.get("cache-control") ?? "", /no-store/, path);
  if (token !== undefined || path === "/auth/token") assert.equal(response.headers.getSetCookie().length, 0, `${path} set a cookie`);
  return { status: response.status, body: text ? JSON.parse(text) : null, cookies: response.headers.getSetCookie() };
}
const signIn = async (user, password = user.password) => call("/auth/token", { method: "POST", body: { grant: "password", email: user.email, password } });
const renew = refreshToken => call("/auth/token", { method: "POST", body: { grant: "refresh", refreshToken } });
/** Answers that carry the time of the answer itself. */
const settle = value => JSON.stringify(value).replace(/"\d{4}-\d\d-\d\dT[^"]*"/g, '"time"');

try {
  if (!expectedRef || !connection) throw new Error("Set EXPECTED_SUPABASE_PROJECT_REF and a database URL.");
  if (expectedRef === "gmrribyxcpcmqlqhdwea") throw new Error("Never run this against production.");
  const url = new URL(connection);
  if (!url.hostname.includes(expectedRef) && !decodeURIComponent(url.username).endsWith(`.${expectedRef}`)) throw new Error("DATABASE_PROJECT_MISMATCH");
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL?.includes(expectedRef)) throw new Error("API_PROJECT_MISMATCH");
  await db.connect();
  for (const user of users) {
    await db.query(`insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current, phone_change, phone_change_token, reauthentication_token)
      values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, extensions.crypt($3, extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '', '', '', '', '')`, [user.id, user.email, user.password]);
    await db.query("insert into auth.identities (id, provider_id, user_id, identity_data, provider, created_at, updated_at) values ($1, $2::text, $2::uuid, $3, 'email', now(), now())",
      [randomUUID(), user.id, JSON.stringify({ sub: user.id, email: user.email, email_verified: true })]);
    await db.query("update public.profiles set full_name = $2, headline = 'Student', self_reported_skills = '{React,SQL}' where id = $1", [user.id, user.name]);
  }

  stage = "who may ask for a token";
  for (const headers of [{ Origin: baseURL }, { "Sec-Fetch-Site": "same-origin" }]) assert.equal((await call("/auth/token", { method: "POST", headers, body: { grant: "password", email: rana.email, password: rana.password } })).status, 403);
  const wrong = await signIn(rana, "not-the-password");
  assert.equal(wrong.status, 401); assert.equal(wrong.body.error.code, "INVALID_CREDENTIALS");

  stage = "sign in and read the own profile";
  const first = await signIn(rana), other = await signIn(omar);
  assert.equal(first.status, 200); assert.equal(first.body.session.email, rana.email);
  assert.ok(first.body.session.expiresAt > Date.now() / 1000 + 300);
  const token = first.body.session.accessToken, otherToken = other.body.session.accessToken;
  const profile = (await call("/profile", { token })).body.profile;
  assert.equal(profile.name, rana.name);
  assert.equal((await call("/profile", { token: otherToken })).body.profile.name, omar.name);

  stage = "change the profile";
  const saved = await call("/profile", { token, method: "PUT", body: { ...profile, headline: "Saved from the app" } });
  assert.equal(saved.status, 200);
  assert.equal((await call("/profile", { token })).body.profile.headline, "Saved from the app");
  assert.equal((await call("/profile", { token: otherToken })).body.profile.headline, "Student");

  stage = "jobs and applications";
  const page = await call("/jobs", { token });
  assert.equal(page.status, 200); assert.ok(page.body.jobs.length > 0);
  const jobId = page.body.jobs[0].id;
  assert.equal((await call(`/jobs/${encodeURIComponent(jobId)}`, { token })).body.job.id, jobId);
  assert.equal((await call("/applications", { token, method: "POST", body: { jobId } })).status, 201);
  const entry = (await call("/applications", { token })).body.applications[0];
  assert.equal(entry.job.id, jobId);
  assert.equal((await call("/applications", { token: otherToken })).body.applications.length, 0);
  const revision = entry.revision, path = `/applications/${encodeURIComponent(jobId)}`;
  assert.equal((await call(path, { token: otherToken, method: "PATCH", body: { revision, status: "Applied" } })).status, 404, "another student's entry does not exist for you");
  const moved = await call(path, { token, method: "PATCH", body: { revision, status: "Applied" } });
  assert.equal(moved.status, 200); assert.equal(moved.body.application.status, "Applied");
  assert.equal((await call(path, { token, method: "PATCH", body: { revision, status: "Saved" } })).status, 409, "an old revision is refused");

  stage = "the website sees the same";
  const web = await call("/auth/login", { method: "POST", headers: { Origin: baseURL }, body: { email: rana.email, password: rana.password } });
  const cookieOf = answer => answer.cookies.map(value => value.split(";")[0]).join("; ");
  const cookie = cookieOf(web);
  assert.ok(cookie.includes("sb-"));
  const routes = ["/profile", "/applications", "/education", "/experience", "/learning", "/workshops", "/courses", "/courses/plan", "/cv-versions", "/portfolio", "/portfolio-site", "/assistant/chats", "/roadmap-feedback", "/career-analysis/demand?career=frontend", "/admin/me", "/admin/analytics", "/admin/audit-log", "/admin/sources"];
  await Promise.all([0, 1, 2].map(async lane => {
    for (const route of routes.filter((_, index) => index % 3 === lane)) {
      const app = await call(route, { token }), browser = await call(route, { cookie });
      assert.equal(app.status, browser.status, route);
      if (!route.startsWith("/admin/")) assert.equal(app.status, 200, route);
      assert.equal(settle(app.body), settle(browser.body), route);
      if (/^\/admin\/(?!me)/.test(route)) assert.equal(app.status, 403, route);
      console.log(`  same answer: ${route} (${app.status})`);
    }
  }));

  stage = "a bad token is never helped by a good cookie";
  for (const bad of ["", "nonsense", "aaa.bbb.ccc", `${token.slice(0, -4)}AAAA`, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY]) for (const route of ["/profile", "/applications", "/jobs"])
    assert.equal((await call(route, { token: bad, cookie })).status, 401, `${route} ${bad.slice(0, 8)}`);
  assert.equal((await call("/profile", { token: otherToken, cookie })).body.profile.name, omar.name, "the token decides, not the cookie");
  assert.equal((await call("/jobs")).status, 200, "visitors can still search");
  assert.equal((await call("/profile")).status, 401);

  stage = "a token cannot change the password";
  assert.notEqual((await call("/auth/password", { token, method: "POST", body: { password: `New-${randomUUID()}!Aa1` } })).status, 200);
  assert.equal((await signIn(rana)).status, 200);

  stage = "renewing";
  const second = await renew(first.body.session.refreshToken);
  assert.equal(second.status, 200); assert.notEqual(second.body.session.refreshToken, first.body.session.refreshToken);
  const now = second.body.session;
  assert.equal((await call("/profile", { token: now.accessToken })).status, 200);
  assert.equal((await renew("made-up-token")).status, 401);

  stage = "signing out ends this phone at once, and only this phone";
  assert.equal((await call("/auth/logout", { token: now.accessToken, method: "POST" })).status, 200);
  assert.equal((await call("/profile", { token: now.accessToken })).status, 401);
  assert.equal((await renew(now.refreshToken)).status, 401);
  assert.equal((await call("/profile", { cookie })).status, 200, "the website stays signed in");

  stage = "a stolen, already used renewal token";
  const thief = await signIn(omar), old = thief.body.session.refreshToken;
  const fresh = await renew(old);
  const newest = await renew(fresh.body.session.refreshToken);
  assert.equal(newest.status, 200);
  await new Promise(done => setTimeout(done, 12000)); // Auth forgives a repeat within 10 seconds (a lost answer)
  const replay = await renew(old);
  assert.equal(replay.status, 401); assert.equal(replay.body.error.code, "SESSION_ENDED");
  const after = (await renew(newest.body.session.refreshToken)).status;
  assert.ok([200, 401].includes(after));
  console.log(`  Supabase setting "Detect and revoke potentially compromised refresh tokens": ${after === 401 ? "on, the whole session ended" : "OFF, only the old token was refused"}`);
  console.log("Token sign-in live check passed.");
} catch (error) {
  console.error(`Token sign-in live check failed at: ${stage}`);
  console.error(error.message);
  process.exitCode = 1;
} finally {
  try {
    await db.query("delete from auth.users where id = any($1::uuid[])", [users.map(u => u.id)]);
    console.log("Temporary accounts removed.");
  } catch (error) { console.error("Cleanup failed:", error.message); process.exitCode = 1; }
  await db.end().catch(() => {});
}
