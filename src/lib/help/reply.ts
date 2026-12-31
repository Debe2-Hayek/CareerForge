import { ASSISTANT_PAGES, showHref } from "../assistant/citations";
import type { Passage } from "../assistant/knowledge";
import type { HelpAnswer } from "./answers";
import { helpKey, helpPages, helpParts } from "./pages";

const showLink = (id: string) => `[${helpParts.get(id)!.name}](${showHref(id)})`;
/** A fixed answer with its link: "Show me" for a part of a page, otherwise the page itself. */
export function answerText(answer: HelpAnswer): string {
  const part = answer.show ? helpParts.get(answer.show) : undefined;
  return `${answer.say}${part ? `\n${showLink(part.id)}` : answer.href ? `\nOpen ${answer.href}` : ""}`;
}
/** Everything about one page: what it is for, where to start, a tip and its parts. */
export function pageText(path: string): string | null {
  const key = helpKey(path);
  if (!key) return null;
  const help = helpPages[key];
  return `**${help.name}.** ${help.about}\n\n**Where to start:** ${help.start}\n\n**Tip:** ${help.tip}\n\n**On this page:**\n${help.parts.map(part => `- **${part.name}${/[?!.]$/.test(part.name) ? "" : ":"}** ${part.text} ${showLink(part.id)}${part.when ? ` (you see it ${part.when})` : ""}`).join("\n")}`;
}
/** The open page as background for the AI, without links. */
export function pageForAi(path: string): string | null {
  const key = helpKey(path);
  if (!key) return null;
  const help = helpPages[key];
  return `${help.name}: ${help.about} Where to start: ${help.start} Tip: ${help.tip} On it: ${help.parts.map(part => `"${part.name}" (${part.text}${part.when ? ` Visible ${part.when}.` : ""})`).join(" ")}`;
}
/** Fixed answers near the question, as numbered passages: the AI answers from them and its source leads to the right place. */
export const helpPassages = (answers: readonly HelpAnswer[]): Passage[] => answers.map(answer => ({
  href: answer.show ? showHref(answer.show) : answer.href && Object.hasOwn(ASSISTANT_PAGES, answer.href) ? answer.href : "/features",
  title: answer.show ? helpParts.get(answer.show)!.name : answer.ask[0].replace(/[[\]]/g, ""), kind: "page", text: `Question: ${answer.ask[0]} Answer: ${answer.say}`
}));
const ABOUT_PAGE = /^(?:(?:please|can you|could you) )*(?:explain|describe|what(?:'s| is| does)?|how does|tell me about|help(?: me)? with|help|help me|i don'?t understand|i do not understand)(?: me)?(?: (?:this|that|the|current) (?:page|screen|site page)| this| it)?(?: (?:do|for|about|work|mean|page|here))*$|^(?:where am i|what (?:can|do|should) i do (?:here|on this page|with this(?: page)?)|what is (?:all )?this(?: for)?|how do i use this(?: page)?|i(?:'m| am) (?:confused|lost)(?: here)?|what now)$/;
/** "What is this?", "help", "what can I do here": the question is about the page that is open. */
export const asksAboutPage = (message: string) => { const text = message.toLowerCase().replace(/[’]/g, "'").replace(/[?!.]+/g, "").replace(/\s+/g, " ").trim(); return text.length < 60 && !/^(?:what|what is|what's|what does|how does|explain|describe|tell me about)$/.test(text) && ABOUT_PAGE.test(text); };
