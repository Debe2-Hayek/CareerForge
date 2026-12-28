import { choose } from "./choose.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { expect } from "./live-expect.mjs";

// Live end-to-end check of Workshops for a temporary signed-in account (run via
// test:account:live against the development database only). Requires migration
// 202611230001_workshop_bookmarks.sql.
/** Runs the operator's review tool exactly as a person would. */
const review = (...args) => execFileSync(process.execPath, ["--import", "tsx", "scripts/review-workshops.mjs", ...args], { encoding: "utf8" });

export async function verifyWorkshopsLive(context) {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(`[${step}] ${page.url()} ${String(error).slice(0, 2600)}`));
  let step = "open";
  const rail = name => page.getByRole("navigation", { name: "Workshop topics" }).getByRole("button", { name });
  const saved = () => page.waitForResponse(response => response.url().endsWith("/api/v1/workshops/bookmarks") && response.status() === 200);
  const cards = () => page.locator("article");
  const card = title => page.locator("article", { has: page.getByRole("button", { name: title, exact: true }) });
  try {
    await page.setViewportSize({ width: 1440, height: 1000 });
    const response = await page.goto("/workshops");
    assert.equal(response.status(), 200);
    assert.ok(response.headers()["cache-control"].includes("no-store"));
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.getByRole("heading", { level: 1, name: "Workshops" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Workshops", exact: true }).first()).toHaveAttribute("aria-current", "page");
    await expect(page.getByText(/hand-checked workshops/)).toBeVisible();

    step = "ring and photos";
    const ring = page.getByRole("region", { name: "Featured workshops" });
    const front = ring.locator("li[data-front]");
    const place = text => expect(ring.locator("p", { hasText: /^\d+ of \d+$/ })).toHaveText(text);
    const settled = () => page.waitForTimeout(900);
    await place("1 of 10");
    // The ring turns on its own after a few seconds; a pointer resting on it holds it still, however slowly the photos load.
    await front.hover();
    await expect(front.locator("img")).toHaveJSProperty("complete", true);
    assert.ok(await front.locator("img").evaluate(image => image.naturalWidth) > 0, "the photo at the front loads");
    await settled();
    const sizes = await ring.locator("li").evaluateAll(list => list.map(item => ({ front: item.hasAttribute("data-front"), size: item.getBoundingClientRect().width * item.getBoundingClientRect().height })));
    const biggest = sizes.reduce((best, item) => item.size > best.size ? item : best);
    assert.ok(sizes.length > 1 && biggest.front, "the card at the front is the biggest");
    const box = await front.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, 100);
    await place("2 of 10");
    await settled();
    await page.mouse.wheel(0, -100);
    await place("1 of 10");
    await settled();
    assert.equal(await page.evaluate(() => scrollY), 0, "the wheel turned the ring, not the page");
    await ring.getByRole("button", { name: "Previous workshop" }).press("Enter");
    await place("10 of 10");
    await settled();
    // Past the last card the page scrolls on, so nobody gets stuck.
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, 300);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
    await page.evaluate(() => scrollTo(0, 0));
    await ring.getByRole("button", { name: "Next workshop" }).press("ArrowRight");
    await place("1 of 10");
    await settled();
    await page.mouse.move(box.x + box.width / 2, box.y + 120);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 - 340, box.y + 120, { steps: 12 });
    await page.waitForTimeout(150);
    await page.mouse.up();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await place(/^[23] of 10$/);
    await settled();
    const side = ring.getByRole("button", { name: /^Bring to the front/, includeHidden: true });
    assert.equal(await side.count(), 9);
    await ring.getByRole("button", { name: "Next workshop" }).press("Home");
    await place("1 of 10");
    await settled();
    await ring.locator("li").nth(1).getByRole("button").evaluate(button => button.click());
    await place("2 of 10");
    await settled();
    const shown = await front.getByRole("heading").innerText();
    await front.getByRole("button", { name: shown, exact: true }).click();
    await expect(page.getByRole("dialog", { name: shown })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.getByLabel("Search workshops").fill("docker");
    await expect(ring).toHaveCount(0);
    await page.getByLabel("Search workshops").fill("");
    await expect(ring).toBeVisible();
    step = "ring moves by itself";
    const fresh = async () => { await page.mouse.move(4, 4); await page.reload(); await place("1 of 10"); };
    await fresh();
    await expect(ring.locator("p", { hasText: /^2 of 10$/ })).toBeVisible({ timeout: 11_000 });
    assert.equal(await page.evaluate(() => document.querySelector("[aria-roledescription=carousel] [role=status]").textContent), "", "automatic moves are not announced");
    // It waits while the mouse is over it, and after being turned by hand.
    const over = await ring.boundingBox();
    await page.mouse.move(over.x + over.width / 2, over.y + over.height / 2);
    await page.waitForTimeout(1500);
    const kept = await ring.locator("p", { hasText: /^\d+ of 10$/ }).innerText();
    await page.waitForTimeout(6500);
    await place(kept);
    await page.mouse.wheel(0, 100);
    await page.mouse.move(4, 4);
    const turned = `${Number.parseInt(kept) + 1} of 10`;
    await place(turned);
    await page.waitForTimeout(6500);
    await place(turned);
    // A cursor that arrives while the ring is moving stops it at once, on a whole workshop.
    await fresh();
    await page.waitForFunction(() => {
      const item = document.querySelector("[aria-roledescription=carousel] li");
      const x = new DOMMatrix(getComputedStyle(item).transform).m41 + item.offsetWidth / 2;
      return performance.now() > 4000 && Math.abs(x) > 8;
    }, null, { timeout: 12_000, polling: "raf" });
    await page.mouse.move(over.x + over.width / 2, over.y + over.height / 2);
    const front3d = () => ring.locator("li[data-front]").evaluate(item => item.style.transform);
    await expect.poll(front3d, { message: "it rests on a whole workshop", timeout: 4000 }).toMatch(/rotateY\(-?0deg\)/);
    const still = await front3d();
    const stopped = await ring.locator("p", { hasText: /^\d+ of 10$/ }).innerText();
    await page.waitForTimeout(6500);
    await place(stopped);
    assert.equal(await front3d(), still);
    // It goes on once the cursor leaves.
    await page.mouse.move(4, 4);
    await expect(ring.locator("p", { hasText: /^\d+ of 10$/ })).not.toHaveText(stopped, { timeout: 8000 });
    // The pause button, remembered.
    await ring.getByRole("button", { name: "Pause the moving workshops" }).click();
    await fresh();
    await page.waitForTimeout(6500);
    await place("1 of 10");
    await expect(ring.getByRole("button", { name: "Let the workshops move" })).toBeVisible();
    // Reduced motion: no movement and nothing to pause.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.reload();
    await expect(ring.getByRole("button", { name: /workshops move|moving workshops/ })).toHaveCount(0);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.reload();

    step = "surprise";
    await page.getByRole("button", { name: "Surprise me" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByRole("dialog").getByText(/^Photo:/)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/\/workshops$/);

    step = "icon rail";
    await rail("Python").click();
    await expect(rail("Python")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("heading", { level: 2, name: "Python" })).toBeVisible();
    await expect(card("CS50's Introduction to Programming with Python")).toBeVisible();
    await expect(card("Web Security Academy")).toHaveCount(0);
    await rail("Python").press("ArrowDown");
    await expect(rail("Cybersecurity")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(card("Web Security Academy")).toBeVisible();
    // Every topic keeps its name, also where the strip has to scroll sideways.
    await expect(rail("Python").getByText("Python", { exact: true })).toBeVisible();
    assert.equal((await rail("Python").boundingBox()).y < (await page.getByLabel("Search workshops").boundingBox()).y, true, "the topics are above the list");
    await page.setViewportSize({ width: 820, height: 1000 });
    await expect(rail("Python").getByText("Python", { exact: true })).toBeVisible();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "the topics scroll inside their strip, not the page");
    await page.setViewportSize({ width: 1440, height: 1000 });

    step = "search and filters combine";
    await rail("All Workshops").click();
    await page.getByLabel("Search workshops").fill("HARVARD");
    await expect(card("CS50's Introduction to Programming with Python")).toBeVisible();
    await expect(card("Bandit Wargame")).toHaveCount(0);
    await page.getByRole("button", { name: "Filters", exact: true }).click();
    await page.getByRole("radio", { name: "Intermediate" }).check();
    await expect(cards()).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Filters, 1 active" })).toBeFocused();
    await rail("Python").click();
    await expect(page.getByRole("heading", { name: "No workshops match" })).toBeVisible();
    await page.getByRole("button", { name: "Reset Filters" }).click();
    await expect(rail("All Workshops")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByLabel("Search workshops")).toHaveValue("");

    step = "bookmarks persist in the account";
    let request = saved();
    await page.getByRole("button", { name: "Save Bandit Wargame" }).click();
    await request;
    await page.reload();
    await expect(rail("My Saved, 1 available")).toBeVisible();
    await rail("My Saved, 1 available").click();
    await expect(cards()).toHaveCount(1);
    await page.route("**/api/v1/workshops/bookmarks", route => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: { message: "Saving is unavailable." } }) }));
    await page.getByRole("button", { name: "Save Bandit Wargame" }).click();
    await expect(page.getByText("Saving is unavailable.")).toBeVisible();
    await expect(cards()).toHaveCount(1);
    await page.unroute("**/api/v1/workshops/bookmarks");

    step = "details, deep link and history";
    await rail("All Workshops").click();
    await page.getByLabel("Search workshops").fill("docker");
    await page.getByRole("button", { name: "Get Started with Docker Containers", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Get Started with Docker Containers" });
    await expect(dialog).toBeVisible();
    await expect(page).toHaveURL(/\?workshop=docker-get-started$/);
    await expect(dialog.getByRole("link", { name: /^Start Learning/ })).toHaveAttribute("rel", "noopener noreferrer");
    await expect(dialog.getByRole("link", { name: "Docker", exact: true })).toHaveAttribute("href", "/learning-roadmap/docker");
    await expect(dialog.getByText("Google Calendar")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(/\/workshops$/);
    await expect(page.getByLabel("Search workshops")).toHaveValue("docker");
    await page.goForward();
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toHaveCount(0);
    await page.goto("/workshops?topic=python&workshop=cs50p");
    await expect(page.getByRole("dialog", { name: "CS50's Introduction to Programming with Python" })).toBeVisible();
    await page.getByRole("button", { name: "Close details" }).click();
    await expect(page).toHaveURL(/\/workshops\?topic=python$/);
    await page.goto("/workshops?workshop=does-not-exist");
    await expect(page.getByText("That workshop is no longer available.")).toBeVisible();
    await page.getByRole("button", { name: "Dismiss" }).click();
    await expect(page).toHaveURL(/\/workshops$/);

    step = "private submission";
    await page.getByRole("button", { name: "Submit workshop" }).click();
    await expect(page.getByText("Saved to your account and visible only to you.")).toBeVisible();
    const modal = page.getByRole("dialog", { name: "Add a workshop" });
    await modal.getByRole("button", { name: "Continue" }).click();
    await expect(modal.getByText("Enter a full address that starts with https://")).toBeVisible();
    await expect(modal.getByLabel("Workshop link")).toBeFocused();
    await modal.getByLabel("Workshop link").fill("https://docs.docker.com/learn/paths/get-started-with-docker-containers/?utm_source=x");
    const title = `Another Docker course ${Date.now()}`;
    await modal.getByLabel("Title").fill(title);
    await choose(modal.getByLabel("Topic"), "Cloud & DevOps");
    await choose(modal.getByLabel("Format"), "Self-Paced / Recorded");
    await modal.getByRole("button", { name: "Continue" }).click();
    await expect(modal.getByText("This workshop is already in the list.")).toBeVisible();
    await modal.getByLabel("Workshop link").fill(`https://example.com/my-course/${Date.now()}`);
    await modal.getByRole("button", { name: "Continue" }).click();
    await modal.getByLabel("What will you be able to do?").fill("Write <b>useful</b> scripts.");
    await choose(modal.getByLabel("Level"), "Beginner");
    await modal.getByLabel("Minutes").fill("90");
    await choose(modal.getByLabel("Cost"), "Free");
    await modal.getByRole("button", { name: "Add workshop" }).click();
    await expect(modal).toHaveCount(0);
    await page.getByLabel("Search workshops").fill("another docker");
    await expect(page.getByText("Added by you")).toBeVisible();
    await expect(page.getByText("Write <b>useful</b> scripts.")).toBeVisible();
    await page.reload();
    await page.getByLabel("Search workshops").fill("another docker");
    const mine = page.getByRole("dialog", { name: title });
    await page.getByRole("button", { name: title, exact: true }).click();
    await expect(mine.getByText("Only you can see this.")).toBeVisible();
    await mine.getByRole("button", { name: "Suggest it to everyone" }).click();
    await expect(mine.getByText("Waiting for review.")).toBeVisible();

    step = "operator review";
    const entry = review("list").split("\n\n").find(block => block.includes(title));
    assert.ok(entry, "the suggestion is waiting");
    assert.equal(/@|user/i.test(entry), false, "no account details are shown");
    const reference = /local-[0-9a-f]{16}#[0-9a-f]{32}/.exec(entry)[0];
    assert.throws(() => review("approve", reference.replace(/.$/, last => last === "0" ? "1" : "0")), "only the exact reviewed text can be approved");
    assert.match(review("approve", reference), /Approved: 1/);
    await page.reload();
    await expect(page.getByText("Approved. Other learners can now see it without your name.")).toBeHidden();
    await page.keyboard.press("Escape").catch(() => {});
    await page.goto("/workshops");
    await page.getByLabel("Search workshops").fill("another docker");
    await expect(page.getByText("Suggested by a learner")).toBeVisible();
    await page.getByRole("button", { name: title, exact: true }).click();
    await expect(mine.getByText("Approved. Other learners can now see it without your name.")).toBeVisible();
    await mine.getByRole("button", { name: "Remove it" }).click();
    await expect(mine).toHaveCount(0);
    await page.reload();
    await page.getByLabel("Search workshops").fill("another docker");
    await expect(page.getByRole("heading", { name: "No workshops match" })).toBeVisible();

    step = "event lifecycle with a controlled clock";
    await page.evaluate(() => localStorage.setItem("careerforge-ring", "off"));
    // The last one-hour session in the list, so replacing ended sessions does not break this check.
    const source = await readFile(new URL("../src/data/workshops/curated.ts", import.meta.url), "utf8");
    const [event, startsAt] = [...source.matchAll(/id: "reactor-\d+".*? title: ("(?:[^"\\]|\\.)*")[\s\S]*?startDateTime: "([^"]+)", durationMinutes: (\d+)/g)]
      .filter(match => match[3] === "60").map(match => [JSON.parse(match[1]), Date.parse(match[2])]).sort((a, b) => b[1] - a[1])[0];
    const after = minutes => new Date(startsAt + minutes * 60_000).toISOString();
    const stamp = minutes => after(minutes).replace(/[-:]|\.\d+/g, "");
    for (const [time, check] of [
      [after(-30), async () => {
        await expect(page.getByRole("timer")).toBeVisible();
        await page.getByRole("button", { name: event, exact: true }).first().click();
        const details = page.getByRole("dialog", { name: event });
        await expect(details.getByRole("link", { name: /^Google Calendar/ })).toHaveAttribute("href", new RegExp(`dates=${stamp(0)}%2F${stamp(60)}`));
        const download = page.waitForEvent("download");
        await details.getByRole("button", { name: "Download .ics" }).click();
        const ics = await readFile(await (await download).path(), "utf8");
        assert.ok(ics.includes(`DTSTART:${stamp(0)}`) && ics.includes("END:VCALENDAR"));
        await page.keyboard.press("Escape");
        // The page stays open while the session starts, then ends.
        await page.clock.fastForward("31:00");
        await expect(page.getByText("Happening Now").first()).toBeVisible();
        await expect(page.getByRole("timer")).toHaveCount(0);
        await page.clock.fastForward("01:01:00");
        await expect(page.getByRole("button", { name: event, exact: true })).toHaveCount(0);
      }],
      [after(30), async () => { await expect(page.getByText("Happening Now").first()).toBeVisible(); }],
      [after(60 + 1 / 60), async () => { await expect(page.getByRole("button", { name: event, exact: true })).toHaveCount(0); }]
    ]) {
      const timed = page;
      await timed.clock.install({ time: new Date(time) });
      await timed.goto("/workshops");
      await timed.clock.runFor(2000);
      await check();
    }
    await page.close();

    step = "responsive layout";
    const view = await context.newPage();
    for (const width of [320, 390, 768, 1440]) {
      await view.setViewportSize({ width, height: 900 });
      for (const path of ["/workshops", "/workshops?workshop=cs50p"]) {
        await view.goto(path);
        await expect(view.getByRole("heading", { level: 1, name: "Workshops", includeHidden: true })).toBeVisible();
        assert.equal(await view.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `horizontal overflow on ${path} at ${width}px`);
      }
      await view.goto("/workshops");
      const strip = await view.getByRole("navigation", { name: "Workshop topics" }).evaluate(element => getComputedStyle(element.querySelector("ul")).flexDirection);
      assert.equal(strip, "row");
      const small = await view.evaluate(() => [...document.querySelectorAll("nav[aria-label='Workshop topics'] button")].filter(button => button.getBoundingClientRect().width < 44 || button.getBoundingClientRect().height < 44).length);
      assert.equal(small, 0, "touch targets");
    }
    // Reflow at 200% text.
    await view.setViewportSize({ width: 390, height: 900 });
    await view.goto("/workshops");
    await view.addStyleTag({ content: "html { font-size: 200% }" });
    assert.equal(await view.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "overflow with larger text");
    // A narrow screen scrolls the topics on their own.
    await view.setViewportSize({ width: 320, height: 700 });
    await view.goto("/workshops");
    // Retried: the page can still be laying out right after it loads.
    await expect.poll(() => view.locator("nav[aria-label='Workshop topics'] ul").evaluate(element => { element.scrollLeft = 999; return element.scrollLeft; }), { message: "topics scroll independently", timeout: 5000 }).toBeGreaterThan(0);

    step = "roadmap link";
    await view.setViewportSize({ width: 1440, height: 1000 });
    await view.goto("/learning-roadmap/docker");
    await view.getByRole("link", { name: /^Get Started with Docker Containers/ }).click();
    await expect(view.getByRole("dialog", { name: "Get Started with Docker Containers" })).toBeVisible();

    step = "API";
    const put = (data, headers) => view.request.put("/api/v1/workshops/bookmarks", { data, headers });
    assert.equal((await put({ workshopId: "cs50p", saved: true }, { origin: "https://evil.example" })).status(), 403);
    assert.equal((await put({ workshopId: "not-real", saved: true })).status(), 404);
    assert.equal((await put({ workshopId: "../x", saved: true })).status(), 400);
    const catalog = await (await view.request.get("/api/v1/workshops")).json();
    assert.ok(catalog.workshops.length >= 20 && catalog.sources.length >= 2);
    console.log(`Workshop sources: ${catalog.sources.map(source => `${source.label} ${source.state} (${source.count})`).join("; ")}`);
    assert.equal((await put({ workshopId: "overthewire-bandit", saved: false })).status(), 200);
    await view.close();
    assert.deepEqual(errors, []);
    console.log("PASS: workshops 3D ring (wheel, drag, keyboard, side cards, moving by itself, pause), photos, surprise, navigation, icon rail (mouse, keyboard, names at every width), search, combined filters, reset, account bookmarks with rollback, details, deep links and history, private submission, countdown to live to ended, calendar export, 320-1440px layouts, larger text, roadmap link and API.");
  } catch (error) {
    await page.screenshot({ path: "test-results/workshops-failure.png", fullPage: true }).catch(() => {});
    error.message = `[workshops step: ${step}] ${error.message}`;
    throw error;
  } finally { await page.close().catch(() => {}); }
}
