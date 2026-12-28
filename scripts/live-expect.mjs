import { expect as base } from "@playwright/test";

// The development server builds a page or route the first time it is used, which can take longer than the usual five seconds.
// A check that is already true still passes at once; only a real failure takes the full time.
export const expect = base.configure({ timeout: 20_000 });

/** Chooses a file once the page has started. Before that nobody listens yet, and the choice would be lost.
 *  Students cannot be that fast: they open the file window with a button that needs the started page. */
export async function chooseFile(input, file) {
  await expect.poll(() => input.evaluate(node => Object.keys(node).some(key => key.startsWith("__reactProps")))).toBe(true);
  await input.setInputFiles(file);
}
