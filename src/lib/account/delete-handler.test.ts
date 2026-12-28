import assert from "node:assert/strict";
import test from "node:test";
import { deleteAccountHandler, type DeletionAccess, type DeletionSession } from "./delete-handler";

const call = (body: unknown, headers: Record<string, string> = {}) => new Request("http://localhost/api/v1/account/delete", { method: "POST", headers: { origin: "http://localhost", host: "localhost", "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
const good = { password: "Right-password-1!", confirm: "DELETE" };

function setup(session: Partial<DeletionSession> = {}) {
  const log: string[] = [];
  const steps: DeletionSession = {
    begin: async () => { log.push("begin"); return { status: "ready", files: ["u/a.pdf"] }; },
    removeFiles: async paths => { log.push(`files:${paths.join()}`); },
    finish: async () => { log.push("finish"); return { status: "deleted" }; },
    close: async () => { log.push("close"); }, ...session
  };
  const access: DeletionAccess = { userId: "u", confirmPassword: async password => password === good.password ? steps : null, forget: async () => { log.push("forget"); } };
  return { log, handler: deleteAccountHandler(async () => access, () => 0) };
}
const code = async (response: Response) => ((await response.json()) as { error: { code: string } }).error.code;

test("files go before the account, then the browser is signed out", async () => {
  const { log, handler } = setup();
  const response = await handler(call(good));
  assert.equal(response.status, 200);
  assert.deepEqual(log, ["begin", "files:u/a.pdf", "finish", "forget", "close"]);
});

test("nothing starts without the right password, the typed word, a session and our own page", async () => {
  const { log, handler } = setup();
  assert.equal(await code(await handler(call({ ...good, password: "wrong" }))), "WRONG_PASSWORD");
  assert.equal((await handler(call({ ...good, confirm: "delete" }))).status, 400);
  assert.equal((await handler(call({ ...good, userId: "someone-else" }))).status, 400);
  assert.equal((await handler(call(good, { origin: "https://evil.example" }))).status, 403);
  assert.equal((await deleteAccountHandler(async () => null, () => 0)(call(good))).status, 401);
  assert.equal((await deleteAccountHandler(async () => ({ userId: "u", confirmPassword: async () => { throw new Error("must not run"); }, forget: async () => undefined }), () => 30)(call(good))).status, 429);
  assert.deepEqual(log, []);
});

test("a file added meanwhile is removed in another round", async () => {
  let finishes = 0;
  const { log, handler } = setup({ finish: async () => ({ status: ++finishes === 1 ? "files" : "deleted" }) });
  assert.equal((await handler(call(good))).status, 200);
  assert.equal(log.filter(entry => entry === "begin").length, 2);
});

test("administrators are refused", async () => {
  const { log, handler } = setup({ begin: async () => ({ status: "admin" }) });
  assert.equal(await code(await handler(call(good))), "ADMIN_ACCOUNT");
  assert.deepEqual(log, ["close"]);
});

test("a failure says honestly whether anything was removed", async () => {
  const early = setup({ begin: async () => { throw new Error("down"); } });
  assert.equal(await code(await early.handler(call(good))), "DELETE_UNAVAILABLE");
  const late = setup({ removeFiles: async () => { throw new Error("storage down"); } });
  assert.equal(await code(await late.handler(call(good))), "DELETE_INCOMPLETE");
  assert.ok(!late.log.includes("finish") && !late.log.includes("forget"));
  const stuck = setup({ finish: async () => ({ status: "files" }) });
  assert.equal(await code(await stuck.handler(call(good))), "DELETE_INCOMPLETE");
});

test("trouble clearing cookies does not turn a finished deletion into an error", async () => {
  const { handler } = setup({ close: async () => { throw new Error("gone"); } });
  assert.equal((await handler(call(good))).status, 200);
});
