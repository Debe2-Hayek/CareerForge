import { sharedEmbeddings, similarity, type Embed } from "../assistant/embeddings";
import { stem } from "../assistant/knowledge";
import { helpAnswers, type HelpAnswer } from "./answers";
import { helpKey, helpParts } from "./pages";

/**
 * Finds the fixed answer for a question about the site. Shared words and meaning count together, because the questions are
 * short: "log me out" shares words with "Log out", and "close my account" means "Delete my account".
 */
const STOP = new Set("a an the is are was be am do does did i me my mine you your it its this that to of in on at for with and or so can could would should will please want need have has get just there here s m im".split(" "));
/** Everyday words for the same thing. */
const SAME: Record<string, string> = { resume: "cv", website: "site", test: "check", quiz: "check", exam: "check", begin: "start", upload: "send", submit: "send", company: "employer", companies: "employer", employers: "employer",
  picture: "photo", tick: "mark", finished: "done", app: "phone", mobile: "phone", iphone: "phone", android: "phone", uni: "university", erase: "delete", remove: "delete", close: "delete", messages: "questions", pay: "free", cost: "free", money: "free", price: "free", timer: "time",
  logout: "log", signout: "sign", template: "design", style: "design", online: "publish", info: "information", bug: "broken", conversations: "chats", conversation: "chats", semester: "next", events: "workshops", event: "workshops" };
const words = (text: string) => [...new Set((text.toLowerCase().normalize("NFKD").replace(/['’]/g, "").match(/[a-z0-9+#]+/g) ?? []).map(word => Object.hasOwn(SAME, word) ? SAME[word] : word).filter(word => !STOP.has(word)).map(stem))];

type Phrase = { answer: HelpAnswer; words: string[]; vector: Float32Array | null };
let index: { embed: Embed | null; phrases: Phrase[]; weight: (word: string) => number } | null = null;
function build() {
  const embed = sharedEmbeddings();
  const phrases = helpAnswers.flatMap(answer => answer.ask.map(ask => ({ answer, words: words(ask), vector: embed && embed(ask) })));
  const seen = new Map<string, number>();
  for (const answer of helpAnswers) for (const word of new Set(answer.ask.flatMap(words))) seen.set(word, (seen.get(word) ?? 0) + 1);
  // A word used by many answers says little; one the answers never use still counts against a match.
  return { embed, phrases, weight: (word: string) => Math.log(1 + helpAnswers.length / (seen.get(word) ?? 0.3)) };
}
const WORD_SHARE = 0.45, SAME_PAGE = 0.03;

export type HelpMatch = { answer: HelpAnswer; score: number };
/** Every answer with its score, best first. */
export function rankHelp(question: string, path = ""): HelpMatch[] {
  const { embed, phrases, weight } = index ??= build();
  const asked = words(question), total = asked.reduce((sum, word) => sum + weight(word), 0);
  if (!asked.length) return [];
  const vector = embed && embed(question), here = helpKey(path);
  const best = new Map<HelpAnswer, number>();
  for (const phrase of phrases) {
    const shared = asked.filter(word => phrase.words.includes(word)).reduce((sum, word) => sum + weight(word), 0);
    const overlap = 2 * shared / (total + phrase.words.reduce((sum, word) => sum + weight(word), 0) || 1);
    const meaning = vector && phrase.vector ? similarity(vector, phrase.vector) : overlap;
    const near = phrase.answer.show && helpParts.get(phrase.answer.show)?.page === here ? SAME_PAGE : 0;
    const score = WORD_SHARE * overlap + (1 - WORD_SHARE) * meaning + near;
    if (score > (best.get(phrase.answer) ?? 0)) best.set(phrase.answer, score);
  }
  return [...best].map(([answer, score]) => ({ answer, score })).sort((a, b) => b.score - a.score);
}

/** From these scores on, an answer is given at once, offered as a choice, or shown to the AI as background. */
export const SURE = 0.72, LIKELY = 0.57, RELATED = 0.3;
const MARGIN = 0.1;
/** Career and coding questions share words with the site's texts ("job", "list", "learn") but are not about the site: no guessing, the AI answers. */
const NOT_THE_SITE = /\binterview|\bsalary\b|\bsalaries\b|\b(?:learn|study) (?:faster|better)\b|\bin (?:python|javascript|typescript|java|c\+\+|c#|php|sql|css|html|react)\b/i;
/** "Am I ready to apply?", "Is my CV good?", "What is my average?": about the person, so a fixed text about the page would miss the point. */
const ABOUT_THEM = /\b(?:am i|are we) (?:ready|good|qualified|enough|too|able)\b|\b(?:is|are) my .*\b(?:good|ok|okay|enough|ready|strong|bad|fine)\b|^what(?:'?s| is| are) my\b|\b(?:worth it|dark side|good idea|bad idea|risks?)\b/i;
export type HelpResult = { kind: "answer"; answer: HelpAnswer } | { kind: "choose"; answers: HelpAnswer[] } | { kind: "none"; related: HelpAnswer[] };
/** One clear answer, a short list to choose from when two are close, or nothing: then the question is for the AI. */
export function findHelp(question: string, path = ""): HelpResult {
  const ranked = rankHelp(question, path), [first, second] = ranked;
  const lead = first ? first.score - (second?.score ?? 0) : 0;
  if (first && !ABOUT_THEM.test(question) && (first.score >= SURE && lead >= MARGIN || first.score >= 0.62 && lead >= 2 * MARGIN || first.score >= 0.95)) return { kind: "answer", answer: first.answer };
  if (first && first.score >= LIKELY && !NOT_THE_SITE.test(question) && !ABOUT_THEM.test(question)) return { kind: "choose", answers: ranked.filter(item => item.score >= first.score - 2 * MARGIN).slice(0, 3).map(item => item.answer) };
  return { kind: "none", related: ranked.filter(item => item.score >= RELATED).slice(0, 6).map(item => item.answer) };
}
