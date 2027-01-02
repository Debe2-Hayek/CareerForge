// Links and citations in the assistant's answers. Browser-safe: no search index is loaded here.

import { helpParts, pageOfPart } from "../help/pages";

/** CareerForge pages the assistant may point to; only these become links. */
export const ASSISTANT_PAGES: Record<string, string> = {
  "/dashboard": "Overview", "/account": "My profile", "/account/verification": "Verify your profile", "/account/history": "Education & experience",
  "/account/projects": "Project interviews", "/skill-checks": "Skill checks", "/career-analysis": "Career analysis",
  "/cv-analysis": "CV analysis", "/learning-roadmap": "Learning roadmap", "/jobs": "Find opportunities",
  "/documents": "CV & Portfolio", "/applications": "Applications", "/applications/add": "Add a job", "/workshops": "Workshops",
  "/academic-planner": "Academic planner", "/graduation-simulator": "Graduation simulator", "/learning-roadmap/projects": "Project ideas", "/learning-roadmap/courses": "Free courses",
  "/documents/versions": "CV versions", "/applications/results": "My results", "/account/certificates": "Workshops & certificates",
  "/account/data": "Your data", "/account/delete": "Delete your account", "/career-assistant": "AI assistant", "/features": "All features", "/privacy": "Privacy", "/forgot-password": "Reset your password"
};

/** "/skill-checks?show=check-list" points at one part of a page: the robot goes there and highlights it. */
export const showHref = (partId: string) => `${pageOfPart(partId)}?show=${partId}`;
export function shownPart(href: string): string | null {
  const id = /\?show=([a-z-]+)$/.exec(href)?.[1];
  return id && helpParts.has(id) && href === showHref(id) ? id : null;
}

/** Addresses in saved chats from before Applications became one place. They still open, and the AI is not told about them. */
const OLD_PAGES = new Set(["/application-agent", "/application-insights"]);
/** An address inside CareerForge that an answer may link to. */
export const isAssistantHref = (href: string) => Object.hasOwn(ASSISTANT_PAGES, href) || OLD_PAGES.has(href) || shownPart(href) !== null || /^\/learning-roadmap\/[a-z0-9-]+(\?(topic|project)=[a-z0-9-]+)?$/.test(href);

const CITATION = /\[([^[\]\n]{1,160})\]\((\/[^()\s]{1,200})\)/g;
const MAX_CITATIONS = 12;
/** The space a removed number leaves before punctuation; "a .py file" keeps its space. */
const SPACE_BEFORE_MARK = / +([.,;:!?](?=\s|$)|\n)/g;

/**
 * Turns the AI's "[1]" into a link to the passage it was given under that number. The AI never writes
 * addresses: links it invents lose their address, and numbers that were not offered are removed.
 */
export function addCitations(answer: string, passages: readonly { title: string; href: string }[]): string {
  let used = 0;
  return answer
    .replace(/\[([^[\]\n]*)\]\([^()\s]*\)/g, "$1")
    .replace(/ ?((?:\[\d{1,2}(?:\s*,\s*\d{1,2})*\][ ,]*)+)/g, (whole: string, group: string, at: number, all: string) => {
      const links = [...new Set((group.match(/\d+/g) ?? []).map(Number))].flatMap(n => {
        const passage = passages[n - 1];
        return passage && isAssistantHref(passage.href) && used++ < MAX_CITATIONS ? [`[${passage.title.replace(/[[\]]/g, "")}](${passage.href})`] : [];
      });
      // "items[0]" in a code example is not a citation.
      if (!links.length && !whole.startsWith(" ") && /\w/.test(all[at - 1] ?? "")) return whole;
      const gap = /[ ,]$/.test(group) ? " " : "";
      return (links.length ? " " + links.join(" ") : "") + gap;
    })
    .replace(SPACE_BEFORE_MARK, "$1").trim();
}
export type Source = { title: string; href: string };
/** The different sources of a saved or new answer, in order of first use. */
export function sourcesOf(answer: string): Source[] {
  const found = new Map<string, Source>();
  for (const [, title, href] of answer.matchAll(CITATION)) if (isAssistantHref(href) && !shownPart(href) && !found.has(href)) found.set(href, { title, href });
  return [...found.values()];
}
/** The answer's words only, for copying and for sending earlier turns back to the AI. */
export const withoutCitations = (answer: string) => answer.replace(CITATION, "").replace(/ {2,}/g, " ").replace(SPACE_BEFORE_MARK, "$1").trim();

export type Segment = { text: string } | { href: string; label: string } | { source: Source };
/** Plain text with sources and known CareerForge paths turned into links; nothing else is linked or rendered as HTML. */
export function linkify(text: string): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  for (const match of text.matchAll(CITATION)) {
    if (!isAssistantHref(match[2])) continue;
    out.push(...linkPaths(text.slice(last, match.index)), { source: { title: match[1], href: match[2] } });
    last = match.index + match[0].length;
  }
  return [...out, ...linkPaths(text.slice(last))];
}
function linkPaths(text: string): Segment[] {
  const paths = Object.keys(ASSISTANT_PAGES).sort((a, b) => b.length - a.length).map(path => path.replace(/[/]/g, "\\/"));
  // A path counts only on its own: not inside another address (https://other.site/skill-checks) or a longer path.
  const pattern = new RegExp(`(?<![\\w.:/-])(${paths.join("|")})(?![\\w/-])`, "g");
  const out: Segment[] = [];
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index! > last) out.push({ text: text.slice(last, match.index) });
    out.push({ href: match[1], label: ASSISTANT_PAGES[match[1]] });
    last = match.index! + match[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}
