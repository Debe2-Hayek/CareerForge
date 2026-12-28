import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { NextRequest } from "next/server";
import { proxy } from "../proxy";
import { securityPolicy } from "./security-policy";
import { themeScript } from "./theme";

const rule = (policy: string, name: string) => policy.split("; ").find(part => part.startsWith(`${name} `)) ?? "";

test("only scripts with this visit's number and the theme script may run", () => {
  const scripts = rule(securityPolicy("abc"), "script-src");
  assert.match(scripts, /'nonce-abc' 'strict-dynamic'/);
  assert.ok(scripts.includes(createHash("sha256").update(themeScript).digest("base64")));
  assert.doesNotMatch(scripts, /unsafe-inline|unsafe-eval|https?:|\*/);
  assert.equal(rule(securityPolicy("abc"), "script-src-attr"), "script-src-attr 'none'");
});

test("development tools are allowed only in development", () => {
  assert.match(rule(securityPolicy("abc", { development: true }), "script-src"), /'unsafe-eval'/);
  assert.equal(rule(securityPolicy("abc"), "connect-src"), "connect-src 'self'");
});

test("pictures may come from the private file storage and from nowhere else", () => {
  assert.equal(rule(securityPolicy("abc", { storage: "https://files.example/path" }), "img-src"), "img-src 'self' data: blob: https://files.example");
  for (const storage of [undefined, "", "not an address"]) assert.equal(rule(securityPolicy("abc", { storage }), "img-src"), "img-src 'self' data: blob:");
});

test("every answer has its own rule, and a visitor cannot choose the number", async () => {
  const seen = new Set<string>();
  for (const path of ["/", "/", "/privacy", "/u/NOT-VALID", "/dashboard"]) {
    const response = await proxy(new NextRequest(`http://localhost:3000${path}`, { headers: { "Content-Security-Policy": "script-src 'nonce-mine'" } }));
    const policy = response.headers.get("content-security-policy") ?? "";
    assert.match(policy, /'nonce-[A-Za-z0-9+/]{24}'/);
    assert.doesNotMatch(policy, /nonce-mine/);
    seen.add(policy);
    const passedOn = response.headers.get("x-middleware-request-content-security-policy");
    if (response.headers.get("x-middleware-next")) assert.equal(passedOn, policy, path);
  }
  assert.equal(seen.size, 5);
});
