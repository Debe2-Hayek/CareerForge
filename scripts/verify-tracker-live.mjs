import { choose } from "./choose.mjs";
import assert from "node:assert/strict";
import { expect } from "./live-expect.mjs";

export async function verifyTrackerLive({ a, b, second, userB }) {
  const list = async client => (await (await client.context.request.get("/api/v1/applications")).json()).applications;
  const endpoint = "/api/v1/applications/1";
  const first = (await list(a))[0];
  assert.equal(first.jobId, "1");
  assert.equal(first.status, "Saved");
  assert.equal((await (await second.context.request.get("/api/v1/applications")).json()).applications[0].revision, first.revision);
  await second.page.goto("/applications");
  const selector = second.page.getByLabel("Status for Junior Frontend Developer");
  await choose(selector, "Interview");
  await expect(second.page.getByRole("region", { name: /Notifications/ })).toContainText("status saved to your account");
  await second.page.reload();
  await expect(selector).toHaveText("Interview");
  assert.equal(await second.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

  // Saving again is idempotent and must preserve Interview, never reset Saved.
  const repeated = await a.context.request.post("/api/v1/applications", { data: { jobId: "1" } });
  assert.equal(repeated.status(), 200);
  assert.equal((await repeated.json()).application.status, "Interview");
  assert.equal((await list(a)).length, 1);
  assert.equal((await a.context.request.patch(endpoint, { data: { status: "Offer", revision: first.revision } })).status(), 409);
  assert.equal((await a.context.request.delete(endpoint, { data: { revision: first.revision } })).status(), 409);
  assert.equal((await a.context.request.post("/api/v1/applications", { data: { jobId: "1", user_id: userB } })).status(), 400);
  assert.equal((await a.context.request.post("/api/v1/applications", { headers: { Origin: "https://untrusted.example" }, data: { jobId: "1" } })).status(), 403);
  assert.equal((await a.context.request.post("/api/v1/applications", { data: { jobId: "missing-role" } })).status(), 404);
  assert.equal((await b.context.request.patch(endpoint, { data: { status: "Offer", revision: first.revision } })).status(), 404);
  assert.equal((await list(b)).length, 0);

  await a.page.goto("/applications");
  const desktopStatus = a.page.getByLabel("Status for Junior Frontend Developer");
  await expect(desktopStatus).toHaveText("Interview");
  // Simulate another device changing the row while this screen stays open.
  const previous = (await list(a))[0];
  assert.equal((await second.context.request.patch(endpoint, { data: { status: "Offer", revision: previous.revision } })).status(), 200);
  await choose(desktopStatus, "Applied");
  await expect(a.page.getByRole("region", { name: /Notifications/ })).toContainText("changed elsewhere");
  await expect(desktopStatus).toHaveText("Offer");

  // A failed write must not display an optimistic success or lose confirmed state.
  await a.page.route("**/api/v1/applications/1", route => route.request().method() === "PATCH"
    ? route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: { code: "TEST_OUTAGE", message: "Temporary outage" } }) }) : route.continue());
  await choose(desktopStatus, { label: "Said no" });
  await expect(a.page.getByRole("region", { name: /Notifications/ })).toContainText("could not be confirmed");
  await expect(desktopStatus).toHaveText("Offer");
  await a.page.unroute("**/api/v1/applications/1");

  // Refresh outage keeps confirmed data visible and blocks edits until retry.
  await a.page.route("**/api/v1/applications", route => route.fulfill({ status: 503, contentType: "application/json", body: "{}" }));
  // The refresh button lives in the folded "About your data" note.
  const dataNote = a.page.locator("details.workspace-data-note");
  if (!(await dataNote.evaluate(element => element.open))) await dataNote.locator("summary").click();
  await a.page.getByRole("button", { name: "Refresh opportunities" }).click();
  await expect(a.page.locator(".account-error[role=alert]")).toContainText("could not be refreshed");
  await expect(desktopStatus).toBeDisabled();
  await a.page.unroute("**/api/v1/applications");
  await a.page.getByRole("button", { name: "Refresh opportunities" }).click();
  await expect(desktopStatus).toBeEnabled();
  await a.page.screenshot({ path: "test-results/tracker-desktop.png", fullPage: true, animations: "disabled" });

  await second.page.goto("/applications");
  await expect(selector).toHaveText("Offer");
  await second.page.screenshot({ path: "test-results/tracker-mobile.png", fullPage: true, animations: "disabled" });
  await second.page.getByRole("button", { name: "Remove Junior Frontend Developer from My jobs", exact: true }).click();
  await expect(second.page.getByRole("region", { name: /Notifications/ })).toContainText("Removed from My jobs");
  await expect(second.page.locator(".tracker-row")).toHaveCount(0);
  await a.page.reload();
  await expect(a.page.locator(".tracker-row")).toHaveCount(0);
  assert.equal((await list(a)).length, 0);
  // Keyboard/dialog assertions moved here because jobs are now account-only.
  assert.equal((await a.context.request.post("/api/v1/applications", { data: { jobId: "1" } })).status(), 201);
  await a.page.goto("/applications");
  await expect(a.page.getByRole("link", { name: "Junior Frontend Developer", exact: true })).toHaveAttribute("href", "/applications/1");
  const remove = a.page.getByRole("button", { name: "Remove Junior Frontend Developer from My jobs", exact: true });
  const bounds = await remove.boundingBox();
  assert.ok(bounds.width >= 44 && bounds.height >= 44);
  // The panel with the posting is on the job search.
  await a.page.goto("/jobs");
  await choose(a.page.getByLabel("Listing type"), "demo");
  const trigger = a.page.getByRole("button", { name: "Junior Frontend Developer", exact: true });
  await trigger.click();
  const dialog = a.page.getByRole("dialog", { name: "Junior Frontend Developer", exact: true });
  await expect(dialog.getByRole("button", { name: "Close role details" })).toBeFocused();
  await a.page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await trigger.click();
  await dialog.getByRole("button", { name: "Remove from My jobs", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Save opportunity" })).toBeVisible();
  await a.page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
  assert.equal((await list(a)).length, 0);
  await a.page.goto("/account");
  console.log("PASS: cross-browser/phone tracker persistence, duplicate-save preservation, conflict recovery, owner isolation, failed write/refresh recovery and removal");
}
