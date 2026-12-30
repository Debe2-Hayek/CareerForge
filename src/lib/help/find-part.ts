import type { HelpPart } from "./pages";

/** Finds a part of a page by its selector or by the words on it. Browser only. */
const seen = (element: Element) => element.getClientRects().length > 0 && !element.closest("[inert], .guide");
const said = (element: Element) => (element.getAttribute("aria-label") ?? (element as HTMLElement).innerText ?? "").replace(/\s+/g, " ").trim().toLowerCase();
export function findPart({ find }: Pick<HelpPart, "find">, root: ParentNode = document): HTMLElement | null {
  if (/^(\[|\.|#|main )/.test(find)) return [...root.querySelectorAll<HTMLElement>(find)].find(seen) ?? null;
  const tag = /^(h[1-6])=(.+)$/.exec(find), wanted = (tag?.[2] ?? find).toLowerCase();
  const all = [...root.querySelectorAll<HTMLElement>(tag ? `main ${tag[1]}` : "main button, main a, main summary, main label, main legend, main h1, main h2, main h3, main dt, main strong")];
  const words = all.map(element => ({ element, text: said(element) }));
  const pick = words.find(item => item.text === wanted && seen(item.element)) ?? words.find(item => item.text.startsWith(wanted) && seen(item.element)) ?? words.find(item => item.text === wanted || item.text.startsWith(wanted));
  if (!pick) return null;
  // Inside a closed fold: open it, so the part can be seen.
  if (!seen(pick.element)) { const fold = pick.element.closest("details:not([open])"); if (!fold) return null; (fold as HTMLDetailsElement).open = true; if (!seen(pick.element)) return null; }
  // A heading stands for its section, when that fits on the screen.
  if (/^H[1-6]$|^LEGEND$/.test(pick.element.tagName)) { const section = pick.element.closest<HTMLElement>("section, fieldset, article"); if (section && section.offsetHeight < window.innerHeight * 0.65) return section; }
  return pick.element;
}
