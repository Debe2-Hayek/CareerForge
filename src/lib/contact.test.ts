import assert from "node:assert/strict";
import test from "node:test";
import { resolveContactEmail } from "./contact";

test("only a plain address becomes the contact link", () => {
  assert.equal(resolveContactEmail(" hello@example.org "), "hello@example.org");
  for (const bad of [undefined, "", "hello", "a@b", "a@example.org?bcc=x@example.org", "<a@example.org>", "a b@example.org"]) assert.equal(resolveContactEmail(bad ?? ""), null);
});
