import { expect, test } from "@playwright/test";

test("the homepage job search opens the real search without an account", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("searchbox", { name: "Search jobs", exact: true }).fill("React");
  await page.getByRole("button", { name: "Search jobs", exact: true }).click();
  await expect(page).toHaveURL(/\/jobs\?q=React$/);
});

test("the homepage graduation example answers a failed course and takes it back", async ({ page }) => {
  await page.goto("/");
  const fail = page.getByRole("button", { name: "I fail Database Systems", exact: true });
  await expect(page.getByText("If you pass everything", { exact: true })).toBeVisible();
  await fail.click();
  await expect(fail).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("If you fail CS320", { exact: true })).toBeVisible();
  await expect(page.getByText(/later, because CS499 has to wait/)).toBeVisible();
  await fail.click();
  await expect(page.getByText("If you pass everything", { exact: true })).toBeVisible();
});

test("homepage links lead to pages that exist and the page describes itself", async ({ page, request }) => {
  await page.goto("/");
  const links = await page.locator("a[href]").evaluateAll(items => [...new Set(items.map(item => item.getAttribute("href")!))]);
  for (const href of links) {
    if (href.startsWith("#")) await expect(page.locator(href), href).toHaveCount(1);
    else expect((await request.get(href, { maxRedirects: 0 })).status(), href).toBeLessThan(400);
  }
  const facts = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent() ?? "");
  const answers = facts["@graph"][1].mainEntity;
  await expect(page.locator("details")).toHaveCount(answers.length);
  const picture = await page.locator('meta[property="og:image"]').getAttribute("content");
  expect((await request.get(new URL(picture!).pathname)).headers()["content-type"]).toBe("image/png");
});
