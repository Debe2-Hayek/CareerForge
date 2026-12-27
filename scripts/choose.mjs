/**
 * Picks an option in a drop-down list, for the browser checks.
 * Works with the app's own list (components/ui/select.tsx) and with a plain browser <select>.
 * `wanted` is the option's value, or { label } for its text.
 */
export async function choose(field, wanted) {
  if (await field.evaluate(node => node.tagName === "SELECT")) return void await field.selectOption(wanted);
  const page = field.page();
  await field.click();
  const list = page.getByRole("listbox");
  await list.waitFor();
  const option = typeof wanted === "string"
    ? list.locator(`[role="option"][data-value=${JSON.stringify(wanted)}]`)
    : list.getByRole("option", { name: wanted.label, exact: true });
  await option.click();
  await list.waitFor({ state: "detached" });
}
