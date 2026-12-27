import { expect, test } from "@playwright/test";
import { features } from "../../src/lib/features";
test("guest direct navigation cannot open private features even with stored demo data", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("careerforge-demo-v1", JSON.stringify({ profile: { name: "Unauthorized local user" } })));
  for (const path of ["/profile", "/features", "/cv", "/portfolio", "/cv/saved", "/portfolio/publication", "/roadmap", "/workshops", "/learning-roadmap/python", "/learning-roadmap/not-a-course", "/learning-roadmap/careers", "/learning-roadmap/product", ...features.map(feature => feature.href).filter(path => path !== "/" && path !== "/jobs")]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByLabel("Email address")).toBeVisible();
    await expect(page.getByText("Unauthorized local user")).toHaveCount(0);
  }
  await page.goto("/");
  await page.getByRole("link", { name: "Create a free account" }).click();
  await expect(page).toHaveURL(/\/register$/);
});

test("guests can open the jobs page, which shows nothing private and still works without the database", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("careerforge-demo-v1", JSON.stringify({ profile: { name: "Unauthorized local user" } })));
  await page.goto("/jobs");
  await expect(page).toHaveURL(/\/jobs$/);
  // These tests run without a database. The full guest list is checked by npm run test:jobs:live.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("The job list is temporarily unavailable.");
  await expect(page.getByRole("link", { name: "Try again" })).toBeVisible();
  await expect(page.getByText("Unauthorized local user")).toHaveCount(0);
  await page.getByRole("link", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
});
