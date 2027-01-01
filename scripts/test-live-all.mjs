/**
 * Runs every signed-in test, one at a time, against a development server that is already running.
 * Run it before every release: a change to one tool can break another tool's page.
 *   AI_FAKE=1 npm run dev     (in another window)
 *   PLAYWRIGHT_BASE_URL=http://localhost:3000 EXPECTED_SUPABASE_PROJECT_REF=<development ref> npm run test:live:all
 * New verify-*-live.mjs files are picked up by themselves. One at a time, because two at once cause false timeouts.
 */
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";

if (!process.env.EXPECTED_SUPABASE_PROJECT_REF || !process.env.PLAYWRIGHT_BASE_URL) throw new Error("Set EXPECTED_SUPABASE_PROJECT_REF and PLAYWRIGHT_BASE_URL.");
const folder = new URL("./", import.meta.url);
/** Files without a browser of their own are parts of test-account-live.mjs, except the token test, which acts as an app. The real-AI test costs money and is run by hand. */
const own = readdirSync(folder).filter(name => /^verify-.*-live\.mjs$/.test(name) && name !== "verify-ai-live.mjs" && readFileSync(new URL(name, folder), "utf8").includes("chromium.launch"));
const failed = [];
const all = ["test-account-live.mjs", "verify-live-jobs-ui.mjs", "verify-token-sign-in-live.mjs", ...own];
for (const name of all) {
  const started = Date.now();
  const run = spawnSync(process.execPath, ["--env-file=.env", `scripts/${name}`], { encoding: "utf8", timeout: 420_000 });
  const ok = run.status === 0;
  console.log(`${ok ? "PASS" : "FAIL"} ${name} (${Math.round((Date.now() - started) / 1000)}s)`);
  if (!ok) { failed.push(name); console.log(`${run.stdout}\n${run.stderr}`.trim().split("\n").slice(-15).join("\n")); }
}
console.log(failed.length ? `${failed.length} failed: ${failed.join(", ")}` : `All ${all.length} signed-in tests passed.`);
process.exitCode = failed.length ? 1 : 0;
