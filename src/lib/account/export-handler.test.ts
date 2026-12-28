import assert from "node:assert/strict";
import test from "node:test";
import { crc32 } from "node:zlib";
import { exportDocument, humanKey } from "./export-document";
import { exportHandler, type ExportAccess } from "./export-handler";
import { safeFileName } from "./zip";

const call = (headers: Record<string, string> = {}) => new Request("http://localhost/api/v1/account/export", { headers: { host: "localhost", ...headers } });
/** Reads the archive through its directory, the way an unzip program does, and checks every checksum. */
function unzip(bytes: Buffer) {
  const end = bytes.length - 22;
  assert.equal(bytes.readUInt32LE(end), 0x06054b50);
  const files = new Map<string, Buffer>();
  let at = bytes.readUInt32LE(end + 16);
  for (let index = 0; index < bytes.readUInt16LE(end + 10); index++) {
    assert.equal(bytes.readUInt32LE(at), 0x02014b50);
    const size = bytes.readUInt32LE(at + 24), length = bytes.readUInt16LE(at + 28), local = bytes.readUInt32LE(at + 42);
    const name = bytes.subarray(at + 46, at + 46 + length).toString("utf8");
    assert.equal(bytes.readUInt32LE(local), 0x04034b50);
    const start = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28);
    const body = bytes.subarray(start, start + size);
    assert.equal(crc32(body), bytes.readUInt32LE(at + 16), name);
    files.set(name, body); at += 46 + length;
  }
  assert.equal(at, end);
  return files;
}
const access = (over: Partial<ExportAccess> = {}): ExportAccess => ({
  userId: "u", read: async () => ({ data: { profile: { full_name: "Rana <script>alert(1)</script>" }, education: [] }, files: [{ path: "u/a.pdf", name: "شهادة.pdf" }, { path: "u/b.png", name: "../../photo.png" }] }),
  file: async path => new TextEncoder().encode(`content of ${path}`), ...over
});

test("one archive holds the readable page, the data and every proof file", async () => {
  const response = await exportHandler(async () => access(), () => 0)(call());
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-disposition")!, /^attachment; filename="careerforge-data-\d{4}-\d\d-\d\d\.zip"$/);
  assert.match(response.headers.get("cache-control")!, /no-store/);
  const files = unzip(Buffer.from(await response.arrayBuffer()));
  assert.deepEqual([...files.keys()], ["your-data.html", "your-data.json", "proof/01-شهادة.pdf", "proof/02--..-photo.png"]);
  assert.equal(files.get("proof/01-شهادة.pdf")!.toString(), "content of u/a.pdf");
  assert.equal(JSON.parse(files.get("your-data.json")!.toString()).profile.full_name, "Rana <script>alert(1)</script>");
  const page = files.get("your-data.html")!.toString();
  assert.ok(!page.includes("<script") && page.includes("alert(1)"), "text from the account cannot run");
  assert.ok(!page.includes(">Education<"), "empty parts are left out");
});

test("a file that cannot be read is named, never dropped silently", async () => {
  let tries = 0;
  const response = await exportHandler(async () => access({ file: async path => path === "u/b.png" ? (tries++, null) : new Uint8Array([1]) }), () => 0)(call());
  const files = unzip(Buffer.from(await response.arrayBuffer()));
  assert.equal(tries, 2);
  assert.match(files.get("proof/NOT-INCLUDED.txt")!.toString(), /photo\.png/);
});

test("other sites, visitors, repeats and failures get a clear refusal", async () => {
  const run = async (handler: (request: Request) => Promise<Response>, headers = {}) => (await handler(call(headers))).status;
  assert.equal(await run(exportHandler(async () => access(), () => 0), { "sec-fetch-site": "cross-site" }), 403);
  assert.equal(await run(exportHandler(async () => null, () => 0)), 401);
  assert.equal(await run(exportHandler(async () => access(), () => 60)), 429);
  assert.equal(await run(exportHandler(async () => access({ read: async () => { throw new Error("down"); } }), () => 0)), 503);
});

test("names and labels are safe and readable", () => {
  assert.equal(safeFileName("a/b\\c:d.pdf"), "a-b-c-d.pdf");
  assert.equal(safeFileName("..."), "file");
  assert.equal(safeFileName(`${"x".repeat(200)}.jpeg`), `${"x".repeat(80)}.jpeg`);
  assert.equal(humanKey("created_at"), "Created");
  assert.equal(humanKey("workMode"), "Work mode");
  const page = exportDocument({ fault_reports: [{ kind: "slow-api" }], profile: { created_at: "2026-01-01", bio: "snake_case", status: "evidence_submitted", full_name: "Rana" } }, [], new Date(0));
  const order = ["<h2>Profile", "Rana", "Evidence submitted", "snake_case", "2026-01-01", "<h2>Fault reports"].map(part => page.indexOf(part));
  assert.ok(order.every((at, index) => at > (order[index - 1] ?? 0)), "topics and fields follow a useful order");
  assert.match(exportDocument({ courses: [{ code: "CS1", is_current: true, created_at: "2026-12-28T09:00:00+02:00" }] }, [], new Date(0)), /2026-12-28 07:00 UTC/);
});
