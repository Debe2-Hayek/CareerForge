import assert from "node:assert/strict";
import { test } from "node:test";
import { tokenHandler, type TokenProvider } from "./token-handlers";

const session = { accessToken: "a.b.c", refreshToken: "refresh-token", expiresAt: 2_000_000_000, email: "student@example.com" };
const good: TokenProvider = { password: async () => ({ session, error: null }), refresh: async () => ({ session, error: null }) };
const open = { password: () => 0, refresh: () => 0 };
const ask = (body: unknown, headers: Record<string, string> = {}) => new Request("http://localhost:3000/api/v1/auth/token", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
const signIn = { grant: "password", email: "student@example.com", password: "password123" }, renew = { grant: "refresh", refreshToken: "refresh-token" };
const code = async (response: Response) => (await response.json()).error.code;

test("the app signs in and renews; nothing is cached or set as a cookie", async () => {
  for (const body of [signIn, renew]) {
    const response = await tokenHandler(() => good, open)(ask(body));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { session });
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(response.headers.get("set-cookie"), null);
  }
});
test("browsers are refused before anything is checked, even from CareerForge itself", async () => {
  const never = () => { throw new Error("must not be reached"); };
  const headers: Record<string, string>[] = [{ Origin: "http://localhost:3000" }, { Origin: "https://other.example" }, { "Sec-Fetch-Site": "same-origin" }, { "Sec-Fetch-Site": "none" }];
  for (const extra of headers) assert.equal((await tokenHandler(never, open)(ask(signIn, extra))).status, 403);
});
test("unexpected input is refused", async () => {
  for (const body of [null, {}, { ...signIn, grant: "magic" }, { ...signIn, role: "admin" }, { ...signIn, email: "x" }, { grant: "refresh" }, { ...renew, refreshToken: "a b" }, { ...renew, password: "x" }])
    assert.equal((await tokenHandler(() => good, open)(ask(body))).status, 400);
});
test("limits apply per email and per address and say how long to wait", async () => {
  const seen: string[] = [];
  const handler = tokenHandler(() => good, { password: email => { seen.push(email); return 30; }, refresh: address => { seen.push(address); return 5; } });
  const first = await handler(ask(signIn));
  assert.equal(first.status, 429); assert.equal(first.headers.get("retry-after"), "30");
  assert.equal((await handler(ask(renew, { "x-forwarded-for": "203.0.113.9, 10.0.0.1" }))).status, 429);
  assert.deepEqual(seen, ["student@example.com", "203.0.113.9"]);
});
test("a refusal ends the session, an outage never does", async () => {
  const answer = (error: { status?: number; code?: string }) => tokenHandler(() => ({ password: async () => ({ session: null, error }), refresh: async () => ({ session: null, error }) }), open);
  assert.equal(await code(await answer({ status: 400, code: "invalid_credentials" })(ask(signIn))), "INVALID_CREDENTIALS");
  assert.equal(await code(await answer({ status: 400, code: "email_not_confirmed" })(ask(signIn))), "EMAIL_NOT_CONFIRMED");
  const ended = await answer({ status: 400, code: "refresh_token_already_used" })(ask(renew));
  assert.equal(ended.status, 401); assert.equal(await code(ended), "SESSION_ENDED");
  for (const error of [{}, { status: 0 }, { status: 503 }, { status: 408 }]) assert.equal((await answer(error)(ask(renew))).status, 503);
  assert.equal((await answer({ status: 429 })(ask(renew))).status, 429);
  const broken = await tokenHandler(() => { throw new Error("private details"); }, open)(ask(signIn));
  assert.equal(broken.status, 503); assert.ok(!(await broken.text()).includes("private details"));
});
