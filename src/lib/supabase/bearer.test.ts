import assert from "node:assert/strict";
import { test } from "node:test";
import { NextRequest } from "next/server";
import { bearerClient, bearerToken } from "./bearer";
import { updateSession } from "./middleware";

const URL_ = "https://example.supabase.co", KEY = "test-publishable-key", TOKEN = "aaa.bbb.ccc";
type Call = { url: string; authorization: string | null };
function service(status: number, body: unknown = {}) {
  const calls: Call[] = [];
  const send = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), authorization: new Headers(init?.headers).get("authorization") });
    return new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  return { calls, send };
}

test("only a Bearer header counts as a token, and its shape is checked", () => {
  assert.equal(bearerToken(null), undefined);
  assert.equal(bearerToken("Basic abc"), undefined);
  assert.equal(bearerToken("Bearer aaa.bbb.ccc"), TOKEN);
  assert.equal(bearerToken("bearer   aaa.bbb.ccc "), TOKEN);
  for (const bad of ["Bearer", "Bearer ", "Bearer abc", "Bearer a.b.c d", "Bearer a.b.c.d", `Bearer ${"a".repeat(5000)}.b.c`]) assert.equal(bearerToken(bad), null, bad.slice(0, 20));
});

test("the token is checked by Auth and carried to the database", async () => {
  const { calls, send } = service(200, { id: "student", email: "s@example.com" });
  const client = bearerClient(URL_, KEY, TOKEN, send);
  const { data } = await client.auth.getUser();
  assert.equal(data.user?.id, "student");
  await client.from("profiles").select("full_name");
  assert.deepEqual(calls.map(call => call.authorization), [`Bearer ${TOKEN}`, `Bearer ${TOKEN}`]);
  assert.match(calls[1].url, /\/rest\/v1\/profiles/);
});

test("a refused token is nobody; an outage is not mistaken for that", async () => {
  for (const status of [401, 403]) {
    const { data, error } = await bearerClient(URL_, KEY, TOKEN, service(status, { code: "bad_jwt", message: "no" }).send).auth.getUser();
    assert.equal(data.user, null); assert.equal(error?.name, "AuthSessionMissingError");
  }
  const { error } = await bearerClient(URL_, KEY, TOKEN, service(503).send).auth.getUser();
  assert.ok(error); assert.notEqual(error.name, "AuthSessionMissingError");
  const none = service(200, { id: "x" });
  assert.equal((await bearerClient(URL_, KEY, null, none.send).auth.getUser()).data.user, null);
  assert.equal(none.calls.length, 0);
});

test("signing out ends only this phone's session", async () => {
  const { calls, send } = service(204);
  assert.equal((await bearerClient(URL_, KEY, TOKEN, send).auth.signOut()).error, null);
  assert.match(calls[0].url, /\/logout\?scope=local$/);
  assert.equal(calls[0].authorization, `Bearer ${TOKEN}`);
  assert.equal((await bearerClient(URL_, KEY, TOKEN, service(403, { message: "gone" }).send).auth.signOut()).error, null);
  assert.ok((await bearerClient(URL_, KEY, TOKEN, service(500, { message: "down" }).send).auth.signOut()).error);
});

test("the proxy leaves token requests alone: no cookie is refreshed or set", async t => {
  const before = [process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY];
  t.mock.method(globalThis, "fetch", async () => { assert.fail("A token request must not refresh a cookie session"); });
  process.env.NEXT_PUBLIC_SUPABASE_URL = URL_; process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = KEY;
  try {
    const response = await updateSession(new NextRequest("http://localhost:3000/api/v1/profile", { headers: { authorization: `Bearer ${TOKEN}`, cookie: "sb-example-auth-token=x" } }));
    assert.equal(response.headers.get("set-cookie"), null);
  } finally {
    if (before[0] === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL = before[0];
    if (before[1] === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY; else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = before[1];
  }
});
