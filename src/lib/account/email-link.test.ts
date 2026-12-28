import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseEmailLink } from "./email-link";
import { emailLinkHandler } from "./email-link-handler";

const token = `pkce_${"a1".repeat(28)}`;
const request = (body: unknown, origin = "http://localhost:3000") => new Request("http://localhost:3000/api/v1/auth/email-link", { method: "POST", headers: { "Content-Type": "application/json", Origin: origin }, body: JSON.stringify(body) });

test("only complete links from our emails are accepted", () => {
  assert.deepEqual(parseEmailLink(`#signup.${token}`), { kind: "signup", token });
  assert.deepEqual(parseEmailLink(`#recovery.${token}`), { kind: "recovery", token });
  for (const bad of ["", "#", "#signup.", "#signup.short", `#invite.${token}`, `#signup.${token}.more`, `#signup.${token}<b>`]) assert.equal(parseEmailLink(bad), null, bad);
});

test("each email leads to the matching step", () => {
  for (const [file, kind] of [["confirmation", "signup"], ["recovery", "recovery"]]) {
    const links = [...readFileSync(`supabase/templates/${file}.html`, "utf8").matchAll(/href="([^"]+)"/g)].map(match => match[1]);
    assert.deepEqual(links, [`{{ .SiteURL }}/email-link#${kind}.{{ .TokenHash }}`]);
  }
});

test("the server decides where to go next and never repeats provider details", async () => {
  const ok = emailLinkHandler(async () => ({ error: null }));
  assert.deepEqual(await (await ok(request({ kind: "signup", token }))).json(), { next: "/login?confirmation=done" });
  assert.deepEqual(await (await ok(request({ kind: "recovery", token }))).json(), { next: "/reset-password" });
  const used = await emailLinkHandler(async () => ({ error: { status: 403, code: "otp_expired" } }))(request({ kind: "signup", token }));
  assert.equal(used.status, 400);
  assert.equal((await used.json()).error.code, "LINK_USED");
  assert.equal((await emailLinkHandler(async () => ({ error: { status: 429 } }))(request({ kind: "signup", token }))).status, 429);
  assert.equal((await emailLinkHandler(async () => { throw new Error("private"); })(request({ kind: "signup", token }))).status, 503);
});

test("other sites and broken input never reach the provider", async () => {
  let calls = 0;
  const handler = emailLinkHandler(async () => { calls++; return { error: null }; });
  assert.equal((await handler(request({ kind: "signup", token }, "https://evil.example"))).status, 403);
  assert.equal((await handler(request({ kind: "signup", token, next: "https://evil.example" }))).status, 400);
  assert.equal((await handler(request({ kind: "signup" }))).status, 400);
  assert.equal(calls, 0);
});
