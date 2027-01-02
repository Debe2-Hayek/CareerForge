import { ALIASES } from "@/data/skill-relations";
import { claimStatusInfo } from "@/lib/claims/model";
import { features } from "@/lib/features";
import { helpPages } from "@/lib/help/pages";
import { roadmaps } from "@/lib/roadmaps/catalog";
import { isAssistantHref } from "./citations";
import { sharedEmbeddings, similarity, type Embed } from "./embeddings";

/**
 * Retrieval for the assistant (the "R" in RAG). It searches CareerForge's own public content:
 * roadmap topics and lessons, project briefs, roadmaps and page descriptions. No personal data is
 * indexed. Two rankings are combined: BM25 for exact words ("Terraform") and vectors for meaning
 * ("blind people" finds accessibility). Both are held in memory and built on first use: the content
 * is small and changes only with the code, so there is nothing to keep in step in a database.
 */
export type Passage = { href: string; title: string; kind: "topic" | "project" | "roadmap" | "page"; text: string };
type Vectors = { title: Float32Array; texts: Float32Array[] };
type Entry = { passage: Passage; terms: Map<string, number>; length: number; vectors: Vectors | null };

const STOP = new Set(("a an the and or but if then else of to in on at by for from with without into about as is are was were be been being am do does did doing done have has had having can could should would will shall may might must " +
  "i me my mine you your yours we us our they them their he she it its this that these those there here what which who whom whose when where why how not no yes so than too very just also more most some any all each " +
  "want need like get got make let please tell explain help know learn learning start use using used good best better way ways thing things something someone people person work works working difference between mean means vs " +
  "hi hello hey thank thanks lot ok okay great cool nice sure bye next first").split(" "));

/** One form for a word's common endings, so "joins", "joined" and "joining" meet. */
export function stem(word: string): string {
  if (word.length <= 3 || /[^a-z]/.test(word)) return word;
  let out = word;
  if (out.endsWith("ies") && out.length > 4) out = `${out.slice(0, -3)}y`;
  else if (/(ss|us|is)$/.test(out)) return out;
  else if (out.endsWith("s")) out = out.slice(0, -1);
  for (const suffix of ["ing", "ed"]) if (out.endsWith(suffix) && out.length - suffix.length >= 3 && /[aeiouy]/.test(out.slice(0, -suffix.length))) {
    out = out.slice(0, -suffix.length);
    if (/([bdgmnprt])\1$/.test(out)) out = out.slice(0, -1);
    break;
  }
  return out.length > 4 && out.endsWith("e") ? out.slice(0, -1) : out;
}

/** Short names that are also everyday or very frequent words here; expanding them drowns the rest of the question. */
const COMMON = new Set(["ai", "ui", "ux", "rest", "node", "express", "github"]);
const aliasOf = new Map(Object.entries(ALIASES).filter(([alias]) => !alias.includes(" ") && !COMMON.has(alias)).map(([alias, name]) => [alias, name.toLowerCase()]));
const split = (text: string) => text.normalize("NFKD").replace(/\p{M}+/gu, "").toLowerCase().match(/[\p{L}\p{N}]+(?:[+#]+|[.'’][\p{L}\p{N}]+)*[+#]*/gu) ?? [];

/** Search words of a text. Short names people type ("k8s", "js") also count as the full name. */
export function searchTerms(text: string): string[] {
  const out: string[] = [];
  for (const raw of split(text)) {
    const word = raw.replace(/['’].*$/, "");
    if (STOP.has(word) || word.length < 2 && !/^[cr]$/.test(word)) continue;
    out.push(stem(word));
    const alias = aliasOf.get(word);
    if (alias) for (const part of split(alias)) if (part !== word) out.push(stem(part));
  }
  return out;
}

/** Everyday words for a subject whose content uses another name. */
const ALSO: [RegExp, string][] = [
  [/\b(blind|deaf|disab(led|ility|ilities)|colou?r-?blind)\b/i, "accessibility screen reader"],
  [/\b(slow|slowly|speed up|faster)\b/i, "performance"],
  // "I am new on this website", "what do I do now on CareerForge": only when the site itself is meant.
  [/\b(new|start|first|next|now|lost)\b.*\b(this|the) (web)?site\b|\b(this|the) (web)?site\b.*\b(start|first|next|now)\b|\b(new|start|first|next|now|lost)\b.*\bcareerforge\b/i, "overview page progress next steps at a glance"]
];

/** The guide's words about a page. They are measured on their own, because one average of two texts is close to neither. */
const helpFor = (href: string) => { const help = Object.hasOwn(helpPages, href) ? helpPages[href] : null; return help && `${help.about} ${help.start} ${help.tip}`; };

function passages(): Passage[] {
  const out: Passage[] = [];
  const seen = new Set<string>();
  for (const roadmap of roadmaps) {
    const base = `/learning-roadmap/${roadmap.id}`;
    out.push({ href: base, title: `${roadmap.title} roadmap`, kind: "roadmap", text: `${roadmap.tagline} Sections in order: ${roadmap.sections.map(section => section.title).join(", ")}.` });
    for (const section of roadmap.sections) for (const topic of section.topics) {
      // A shared topic is the same everywhere: one passage, linked in the first roadmap that has it.
      const key = topic.shared ? topic.id : `${roadmap.id}/${topic.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const { lesson, guide } = topic;
      out.push({
        href: `${base}?topic=${topic.id}`, title: topic.shared ? topic.title : `${topic.title} (${roadmap.title})`, kind: "topic",
        text: [topic.summary, lesson && `${lesson.idea} ${lesson.points.join(". ")}. Practice: ${lesson.practice}`, guide && `${guide.why} Practice: ${guide.exercises.slice(0, 2).join(" ")}`].filter(Boolean).join(" ")
      });
    }
    for (const project of roadmap.projects) out.push({
      href: `${base}?project=${project.id}`, title: `Project: ${project.title} (${roadmap.title}, ${project.level})`, kind: "project",
      text: `${project.summary} Requirements: ${project.requirements.join("; ")}.${project.skills.length ? ` Skills: ${project.skills.join(", ")}.` : ""}`
    });
  }
  // "Verify my profile" has its own, fuller passage below.
  for (const feature of features) if (feature.id !== "verification" && feature.status !== "Planned" && feature.status !== "Stretch" && isAssistantHref(feature.href)) out.push({ href: feature.href, title: `${feature.label} page`, kind: "page", text: [feature.description, helpFor(feature.href)].filter(Boolean).join(" ") });
  out.push({ href: "/account/verification", title: "Verify your profile page", kind: "page", text: `Send proof such as a certificate or diploma for a skill, job or degree. Trust labels: ${Object.values(claimStatusInfo).map(info => `${info.label}: ${info.help}`).join(" ")}` });
  return out;
}

const TITLE_WEIGHT = 3, K1 = 1.2, B = 0.5;
type Index = { entries: Entry[]; seenIn: Map<string, number>; average: number; embed: Embed | null };
let index: Index | null = null;

function buildIndex(): Index {
  // Without the vector files the assistant still searches by keyword.
  const embed = sharedEmbeddings();
  const seenIn = new Map<string, number>();
  const entries = passages().map((passage): Entry => {
    const terms = new Map<string, number>(), help = passage.kind === "page" ? helpFor(passage.href) : null;
    const add = (words: string[], weight: number) => { for (const word of words) terms.set(word, (terms.get(word) ?? 0) + weight); };
    // The roadmap name in brackets counts as text: as a title it would put its whole roadmap first.
    const [, title, within = ""] = /^(.*?)(?: \((.*)\))?$/.exec(passage.title)!;
    add(searchTerms(title), TITLE_WEIGHT);
    add(searchTerms(within), 1);
    add(searchTerms(passage.text), 1);
    for (const word of terms.keys()) seenIn.set(word, (seenIn.get(word) ?? 0) + 1);
    return { passage, terms, length: [...terms.values()].reduce((sum, count) => sum + count, 0), vectors: embed && { title: embed(passage.title), texts: (help ? [passage.text.slice(0, -help.length), help] : [passage.text.slice(0, 500)]).map(text => embed(`${passage.title}. ${text}`)) } };
  });
  return { embed, entries, seenIn, average: entries.reduce((sum, entry) => sum + entry.length, 0) / entries.length };
}

/** Keyword ranking (BM25), best first; ties keep content order. */
function byKeyword({ entries, seenIn, average }: Index, words: string[]): Entry[] {
  const scored: { entry: Entry; score: number }[] = [];
  for (const entry of entries) {
    let score = 0;
    for (const word of words) {
      const count = entry.terms.get(word);
      if (!count) continue;
      const n = seenIn.get(word)!;
      score += Math.log(1 + (entries.length - n + 0.5) / (n + 0.5)) * count * (K1 + 1) / (count + K1 * (1 - B + B * entry.length / average));
    }
    if (score > 0) scored.push({ entry, score });
  }
  return scored.sort((a, b) => b.score - a.score).map(item => item.entry);
}

/** Part of the similarity that comes from the title alone. */
const TITLE_SHARE = 0.3;
/** Below this similarity to every passage, a question is not about anything in the content. */
const ON_TOPIC = 0.46;
/** Reciprocal rank fusion: a passage near the top of either list does well, in both lists better. */
const DEPTH = 50, RRF = 60;

/** The passages that best answer a question, best first; none for small talk and off-topic questions. */
export function findPassages(asked: string, limit = 5): Passage[] {
  const question = [asked, ...ALSO.filter(([pattern]) => pattern.test(asked)).map(([, words]) => words)].join(" ");
  const words = [...new Set(searchTerms(question))];
  if (!words.length) return [];
  const current = index ??= buildIndex();
  const keyword = byKeyword(current, words);
  if (!current.embed) return keyword.slice(0, limit).map(entry => entry.passage);
  const vector = current.embed(question);
  const meaning = current.entries.map(entry => ({ entry, score: (1 - TITLE_SHARE) * Math.max(...entry.vectors!.texts.map(text => similarity(vector, text))) + TITLE_SHARE * similarity(vector, entry.vectors!.title) })).sort((a, b) => b.score - a.score);
  if (meaning[0].score < ON_TOPIC) return [];
  const points = new Map<Entry, number>();
  for (const list of [keyword, meaning.map(item => item.entry)]) list.slice(0, DEPTH).forEach((entry, i) => points.set(entry, (points.get(entry) ?? 0) + 1 / (RRF + i + 1)));
  return [...points].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([entry]) => entry.passage);
}
export const allPassages = (): readonly Passage[] => (index ??= buildIndex()).entries.map(entry => entry.passage);
