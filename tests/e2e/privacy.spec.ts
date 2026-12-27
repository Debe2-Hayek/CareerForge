import { expect, test } from "@playwright/test";

test("the privacy page is public, linked and easy to move through", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("link", { name: "Privacy", exact: true }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole("heading", { level: 1, name: "Your data, in plain words." })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  const contents = page.getByRole("navigation", { name: "On this page" }).getByRole("link");
  for (const link of await contents.all()) await expect(page.locator((await link.getAttribute("href"))!)).toBeVisible();
  await contents.filter({ hasText: "Proof you upload" }).click();
  await expect(page.getByRole("heading", { name: "Proof you upload" })).toBeInViewport();
  await page.goto("/register");
  await expect(page.getByRole("link", { name: "How we use your data" })).toHaveAttribute("href", "/privacy");
});
