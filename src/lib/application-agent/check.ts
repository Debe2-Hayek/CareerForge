import { SourceText } from "@/lib/ai/grounding";
import { detectSkills } from "@/lib/jobs/text-signals";
import { linkSkill } from "@/lib/skill-match";
import type { AgentFact, Draft, Issue } from "./model";

/**
 * The fact check (report FR-7.9): plain code that refuses skills, numbers, names, praise and results
 * the profile does not hold. No AI can overrule it. It compares words, so a false sentence made of the
 * profile's own words passes here; the meaning check (agents.ts) is there for those.
 */
export type CheckContext = { facts: readonly AgentFact[]; job: { title: string; company: string; description: string }; skills: readonly string[]; shares?: typeof SHARES };
/** How much of a sentence's wording its facts must cover. Chosen with scripts/measure-fact-check.ts. */
export const SHARES = { highlights: 0.45, summary: 0.35, letter: 0.4 };
export type Section = "summary" | "highlights" | "letter";

const PRAISE = /\b(expert|expertise|guru|ninja|world-class|award|awarded|certified|certification|proven track record|extensive|seasoned|highly experienced|years of experience|top performer|best in class)\b/gi;
const COUNT_WORDS = /\b(two|three|four|five|six|seven|eight|nine|ten|dozens?|hundreds?|thousands?|several|many|multiple)\s+(years?|months?|clients?|customers?|users?|projects?|teams?|people)\b/gi;
/** A past deed of the applicant, which needs a fact behind it. */
const DEED = /\b(i|my|i've|we)\b.*\b(built|build|led|managed|developed|designed|worked|created|delivered|achieved|improved|increased|reduced|won|graduated|studied|earned|launched|taught|trained|wrote|maintained|supported|implemented)\b/i;
/** CareerForge's own trust labels mean nothing to an employer. */
const LABEL = /\b(self[- ](declared|reported)|verified|under review)\b/i;
/** Results are the easiest thing to invent: "…to improve reliability". */
const RESULT = /\b(improv|increas|reduc|boost|optimi[sz]|accelerat|doubl|tripl|streamlin)\p{L}*/giu;
/** "I am applying for the Data Analyst role" names the job, not a skill of the applicant. */
const NAMES_JOB = /\b(role|position|opening|vacancy|internship|job|apply|applying|application)\b/i;
const ORDINARY = new Set("i i'm i've i'd i'll dear hiring manager team sincerely regards kind best yours cv english monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december".split(" "));

export const sentencesOf = (text: string) => text.split(/(?<=[.!?])\s+(?=[\p{Lu}\p{N}"“])/u).map(value => value.trim()).filter(Boolean);
const flat = (value: string) => ` ${value.normalize("NFKD").replace(/\p{M}+/gu, "").toLowerCase().replace(/[^\p{L}\p{N}+#]+/gu, " ").trim()} `;

/** Why a sentence cannot be used, or null when the applicant's own records support it. */
export function problemWith(sentence: string, factIds: readonly string[], section: Section, context: CheckContext): string | null {
  const { facts, job, skills, shares = SHARES } = context;
  const cited = facts.filter(fact => factIds.includes(fact.id));
  const own = facts.map(fact => fact.text).join("\n");
  const posting = `${job.title}\n${job.company}\n${job.description}`;
  if (/https?:|www\.|@/.test(sentence)) return "It contains an address.";
  if (LABEL.test(sentence)) return "It repeats an internal label. Name the skill plainly.";
  if (section !== "letter" && !cited.length) return "It names no fact from the profile.";
  const deed = DEED.test(sentence);
  const said = section === "letter" && !deed && NAMES_JOB.test(sentence) ? sentence.replaceAll(job.title, " ") : sentence;
  const missing = detectSkills(said).filter(skill => { const link = linkSkill(skill, [...skills]); return !(link && link.relation !== "related") && !flat(own).includes(flat(skill)); });
  if (missing.length) return `It mentions ${missing.join(", ")}, which the profile does not have.`;
  // Numbers from the posting ("3+ years") may not turn into claims about the applicant.
  if (!new SourceText(own).supportsProse(sentence, 0)) return "It has a number that is not in the profile.";
  const phrases = [...sentence.matchAll(PRAISE), ...sentence.matchAll(COUNT_WORDS)].map(match => match[0]);
  const invented = phrases.find(phrase => !flat(own).includes(flat(phrase)));
  if (invented) return `It claims "${invented}", which the profile does not say.`;
  const result = section !== "letter" || deed ? [...sentence.matchAll(RESULT)].find(match => !flat(own).includes(` ${match[1].toLowerCase()}`)) : undefined;
  if (result) return `It claims a result ("${result[0]}") that the profile does not state.`;
  const known = flat(`${own}\n${posting}\n${skills.join(" ")}`);
  const names = [...sentence.matchAll(/(?<=[\p{Ll}\p{N},;:)'’]\s)\p{Lu}[\p{L}\p{N}+#.&'’-]*/gu)].map(match => match[0].replace(/[.'’-]+$/, "").replace(/['’]s$/, ""));
  const stranger = names.find(name => !ORDINARY.has(name.toLowerCase()) && !known.includes(flat(name)));
  if (stranger) return `It names "${stranger}", which is in neither the profile nor the posting.`;
  if (section === "highlights" && !new SourceText(cited.map(fact => fact.text).join("\n")).supportsProse(sentence, shares.highlights)) return "It says more than the fact it cites.";
  if (section === "summary" && !new SourceText(`${cited.map(fact => fact.text).join("\n")}\n${posting}`).supportsProse(sentence, shares.summary)) return "It says more than the facts it cites.";
  if (section === "letter" && deed && !(cited.length && new SourceText(`${cited.map(fact => fact.text).join("\n")}\n${posting}`).supportsProse(sentence, shares.letter))) return "It describes something you did without a fact that shows it.";
  return null;
}

/** Phrases every recruiter has read a thousand times. Only the AI's own text is held to this; the student may write what they like. */
const EMPTY = /\b(excited|thrilled|passionate|passion for|cutting[- ]edge|dynamic (team|company|environment)|(strong|perfect|great|ideal) (fit|match|candidate)|i am confident|fast[- ]paced|team player|hard[- ]working|eager to leverage|enthusiasm|collaborative environment)\b/i;
const emptyPhrase = (sentence: string) => { const found = EMPTY.exec(sentence); return found ? `"${found[0]}" is an empty phrase. Say something concrete or leave it out.` : null; };

/** Every unsupported sentence of a draft. */
export function checkDraft(draft: Draft, context: CheckContext): Issue[] {
  const issues: Issue[] = [];
  const headline = headlineProblem(draft.headline, context);
  if (headline) issues.push({ by: "check", text: draft.headline.slice(0, 300), problem: headline });
  for (const section of ["summary", "highlights", "letter"] as const) for (const claim of draft[section]) for (const sentence of sentencesOf(claim.text)) {
    const problem = problemWith(sentence, claim.facts, section, context) ?? emptyPhrase(sentence);
    if (problem) issues.push({ by: "check", text: sentence.slice(0, 300), problem: problem.slice(0, 300) });
  }
  return issues.slice(0, 12);
}
function headlineProblem(headline: string, context: CheckContext): string | null {
  const own = new SourceText(`${context.facts.map(fact => fact.text).join("\n")}\n${context.skills.join(" ")}`);
  return headline && !own.supportsProse(headline, 0.6) ? "The headline is not based on the profile." : headline ? problemWith(headline, context.facts.map(fact => fact.id), "summary", context) : null;
}

/** Every sentence of a draft, once. */
export const allSentences = (draft: Draft) => [...new Set([draft.headline, ...[...draft.summary, ...draft.highlights, ...draft.letter].flatMap(claim => sentencesOf(claim.text))].filter(Boolean))];

/** The draft without unsupported sentences, or those in `refused`, and how many were left out. */
export function keepSupported(draft: Draft, context: CheckContext, refused: ReadonlySet<string> = new Set()): { draft: Draft; removed: number } {
  let removed = 0;
  const clean = (section: Section) => draft[section].flatMap(claim => {
    const kept = sentencesOf(claim.text).filter(sentence => (!refused.has(sentence) && problemWith(sentence, claim.facts, section, context) === null && !emptyPhrase(sentence)) || (removed++, false));
    return kept.length ? [{ text: kept.join(" "), facts: claim.facts }] : [];
  });
  const headline = refused.has(draft.headline) || headlineProblem(draft.headline, context) ? (removed++, "") : draft.headline;
  return { draft: { headline, summary: clean("summary"), highlights: clean("highlights"), letter: clean("letter") }, removed };
}
