import { expect, test } from "@playwright/test";

const pages = ["/", "/login", "/register", "/forgot-password", "/confirm-email", "/email-link", "/privacy", "/goodbye", "/jobs", "/nowhere"];

test("every public page works under its script rule", async ({ page }) => {
  test.setTimeout(90_000);
  const blocked: string[] = [], numbers = new Set<string>();
  page.on("console", message => { if (/Content Security Policy/i.test(message.text())) blocked.push(`${page.url()} ${message.text()}`); });
  for (const path of pages) {
    const response = await page.goto(path, { waitUntil: "networkidle" });
    const policy = response?.headers()["content-security-policy"] ?? "";
    numbers.add(/'nonce-([^']+)'/.exec(policy)?.[1] ?? "");
    expect(await page.locator("script[src]").count(), path).toBeGreaterThan(0);
  }
  expect(blocked).toEqual([]);
  expect(numbers.size).toBe(pages.length);
  expect(numbers.has("")).toBe(false);
});

test("text smuggled into a page never runs", async ({ page }) => {
  await page.route("**/privacy", async route => {
    const response = await route.fetch();
    const body = (await response.text()).replace("</body>", `<script>window.smuggled = "script"</script><img src="x:" onerror="window.smuggled = 'image'"><script src="data:text/javascript,window.smuggled='address'"></script></body>`);
    await route.fulfill({ response, body });
  });
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await page.locator('img[src="x:"]').count()).toBe(1);
  expect(await page.evaluate(() => (window as unknown as { smuggled?: string }).smuggled)).toBeUndefined();
});
