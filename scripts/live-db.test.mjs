import assert from "node:assert/strict";
import { test } from "node:test";
import { liveDb } from "./live-db.mjs";

const fake = answers => { let made = 0; return { made: () => made, create: () => { made++; return { on() {}, async connect() {}, async end() {}, async query() { const next = answers.shift(); if (next instanceof Error) throw next; return next; } }; } }; };

test("a dropped connection is opened again and the question repeated", async () => {
  const server = fake([new Error("Connection terminated unexpectedly"), { rows: [1] }]);
  const db = liveDb({}, server.create);
  await db.connect();
  assert.deepEqual(await db.query("select 1"), { rows: [1] });
  assert.equal(server.made(), 2);
});

test("a real database error is reported and not repeated", async () => {
  const server = fake([new Error("duplicate key value violates unique constraint"), { rows: [] }]);
  const db = liveDb({}, server.create);
  await db.connect();
  await assert.rejects(db.query("insert"), /duplicate key/);
  assert.equal(server.made(), 1);
});

test("inside a transaction nothing is repeated", async () => {
  const server = fake([{ rows: [] }, new Error("read ECONNRESET"), { rows: ["after"] }]);
  const db = liveDb({}, server.create);
  await db.connect();
  await db.query("begin");
  await assert.rejects(db.query("delete from everything"), /ECONNRESET/);
  assert.deepEqual(await db.query("select 1"), { rows: ["after"] });
});
