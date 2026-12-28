import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { features } from "./features";
import { LAST_STEP, intro, outro, pageHelp, placeCard, scrollNeeded, stops, type Box } from "./guide";

const source = (function files(folder: string): string[] { return readdirSync(folder, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? files(join(folder, entry.name)) : /(?<!\.test)\.(tsx|jsx)$/.test(entry.name) ? [readFileSync(join(folder, entry.name), "utf8")] : []); })("src/components").join("\n");

test("every stop and every page help is about a page that works today", () => {
  const ready = new Set(features.filter(feature => feature.status === "Available" || feature.status === "Pilot").map(feature => feature.href));
  assert.equal(stops.length, 6);
  assert.equal(LAST_STEP, 7);
  for (const href of [...stops.map(stop => stop.href), ...Object.keys(pageHelp)]) assert.ok(ready.has(href), href);
  for (const stop of stops) assert.ok(pageHelp[stop.href], `${stop.href} has help`);
  for (const [href, help] of Object.entries(pageHelp)) assert.equal(help.name, features.find(feature => feature.href === href)!.label);
});

test("what a stop points at still exists in the pages", () => {
  for (const { target } of stops) {
    const mark = /^\[(data-guide="[a-z]+")\]/.exec(target)?.[1];
    assert.ok(mark && source.includes(mark), target);
  }
});

test("names in quotes and numbers in the texts match the pages", () => {
  const words = Object.values(pageHelp).flatMap(help => [help.start, help.tip]).join(" ");
  assert.ok(words.includes("Explain with AI") && source.includes("Explain with AI"));
  assert.ok(words.includes("Strong match") && readFileSync("src/lib/jobs/search.ts", "utf8").includes("Strong match"));
  assert.ok(words.includes("Next step") && readFileSync("src/lib/journey.ts", "utf8").includes("Next step"));
  const checks = readFileSync("src/lib/skill-checks.ts", "utf8");
  assert.match(checks, /QUESTION_COUNT = 5\b/);
  assert.match(checks, /PASS_MARK = 4\b/);
});

test("the texts stay short and plain", () => {
  for (const { title, text } of [intro, outro, ...stops]) { assert.ok(title.length <= 24, title); assert.ok(text.length <= 125, text); }
});

const card = { width: 340, height: 270 }, desktop = { width: 1280, height: 800 }, phone = { width: 390, height: 844 };
const cross = (a: Box, b: Box) => a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;
test("the card stays on the screen and beside what it explains", () => {
  const targets: Box[] = [{ left: 320, top: 330, width: 310, height: 240 }, { left: 960, top: 120, width: 300, height: 240 }, { left: 300, top: 80, width: 940, height: 120 }, { left: 300, top: 560, width: 940, height: 200 }];
  for (const target of targets) {
    const { spot, card: at } = placeCard(target, card, desktop);
    assert.ok(at && at.left >= 0 && at.top >= 0 && at.left + card.width <= desktop.width && at.top + card.height <= desktop.height);
    assert.equal(cross(spot, { ...at, ...card }), false);
  }
});
test("something too big for the screen still leaves the card on it", () => {
  const { spot, card: at } = placeCard({ left: 300, top: 80, width: 960, height: 2400 }, card, desktop);
  assert.ok(spot.top + spot.height <= desktop.height && at!.left + card.width <= desktop.width && at!.top + card.height <= desktop.height);
});
test("on a phone the bright area ends above the card", () => {
  const { spot, card: at } = placeCard({ left: 16, top: 90, width: 358, height: 900 }, card, phone);
  assert.equal(at, null);
  assert.ok(spot.top + spot.height <= phone.height - card.height);
});
test("the page scrolls only when it has to", () => {
  assert.equal(scrollNeeded({ left: 0, top: 200, width: 300, height: 200 }, card, desktop), 0);
  assert.ok(scrollNeeded({ left: 0, top: 1500, width: 300, height: 200 }, card, desktop) > 0);
  assert.ok(scrollNeeded({ left: 0, top: 500, width: 300, height: 200 }, card, phone) > 0, "it would be under the card");
});
