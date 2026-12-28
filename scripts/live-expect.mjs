import { expect as base } from "@playwright/test";

// The development server builds a page or route the first time it is used, which can take longer than the usual five seconds.
// A check that is already true still passes at once; only a real failure takes the full time.
export const expect = base.configure({ timeout: 20_000 });
