import type { AccountProfile } from "../account/schemas";
import type { StrengthStep } from "../profile-strength";
import { nextQuestion } from "./fields";

/** "Make my profile better": what would help this student most, read from the profile itself, so no advice is guessed. Browser-safe. */
export type Strength = { percent: number; steps: StrengthStep[] };

/** `write`: the student wants new texts, and not only an opinion. Null when the message is about something else. */
export function readReview(low: string): { write: boolean } | null {
  const said = low.replace(/,? (?:please|pls|plz|for me|now|a bit|a little)$/g, ""), mine = "(?:my|the) (?:careerforge )?(?:profile|account profile)";
  if (new RegExp(`^(?:make|get) ${mine} (?:look |sound |be )?(?:a lot |much |more |way )?(?:better|stronger|nicer|good|great|strong|professional|attractive|interesting|impressive|perfect|stand out|complete)$`).test(said)
    || new RegExp(`^(?:improve|upgrade|boost|strengthen|polish|enhance|optimi[sz]e|fix|better) ${mine}$`).test(said) || new RegExp(`^${mine} (?:is|looks) (?:so |very |too |really )?(?:bad|weak|boring|poor|empty)(?:,? (?:help|fix it|improve it|make it better))?$`).test(said)) return { write: true };
  if (new RegExp(`^(?:check|review|rate|look at|judge|evaluate) ${mine}$`).test(said)
    || new RegExp(`^(?:how (?:can|do|could|should|to)(?: i| you| we)?|what (?:can|should|could) i(?: do to)?|what to) (?:(?:make|get) ${mine} (?:look )?(?:better|stronger|more professional|stand out)|(?:improve|strengthen|boost|fix|change)(?: in| on| about)? ${mine})$`).test(said)
    || new RegExp(`^(?:how (?:good|strong) is|is) ${mine}(?: (?:good|strong|ok|okay|fine|good enough|strong enough))?$`).test(said) && (/^how/.test(said) || /(?:good|strong|ok|okay|fine|enough)$/.test(said)) || new RegExp(`^what(?:'s| is) (?:wrong|weak) (?:with|in) ${mine}$`).test(said)) return { write: false };
  return null;
}

const ADVICE: Record<string, string> = {
  story: "Write two or three sentences about you: what you like, what you are good at and what you want next. Say \"write my about me text\"",
  education: "Add your degree with its dates. Say for example \"add my degree BS Biology at Lebanese University from September 2022 to June 2025\"",
  work: "Show something you did: a job, an internship or a university project. Say for example \"change my featured project to …\"",
  proof: "Send one proof, such as a diploma, certificate or letter: /account/verification",
  trust: "Get one fact confirmed. The fastest way is to pass a short skill check: /skill-checks"
};
function adviceFor(step: StrengthStep, profile: AccountProfile) {
  if (step.id === "intro") return profile.headline.trim() ? "Add your name. Say \"change my name to …\"" : "Add a headline that says which job you want. Say \"change my headline to …\"";
  if (step.id === "skills") { const have = profile.skills.length; return `${have ? `You list ${have} skill${have > 1 ? "s" : ""}; add ${3 - have} more` : "List three skills"} that you have really used. Say for example "add Excel to my skills"`; }
  return ADVICE[step.id] ?? step.label;
}
/** A start of one or two words, such as "Student", tells an employer nothing. */
const bareHeadline = (headline: string) => !!headline.trim() && headline.trim().split(/\s+/).length < 3;

export function reviewText(profile: AccountProfile, { percent, steps }: Strength): string {
  const open = steps.filter(step => !step.done), points = open.slice(0, 4).map(step => `${adviceFor(step, profile)} (+${step.points}%)`);
  if (bareHeadline(profile.headline)) points.unshift(`Your headline is only "${profile.headline.trim()}". Say which job you want and what you work with`);
  // A job counts as work too, so the score can be full while the project is still empty.
  if (!profile.project.trim() && !open.some(step => step.id === "work")) points.push("Describe one project you made: what it does, what you did and with which tools. Say \"change my featured project to …\"");
  if (!profile.location.trim()) points.push("Add your city. Say \"change my city to …\"");
  const score = `Your profile is at ${percent}%.`;
  if (!points.length) return `${score} Every part is filled in and something is confirmed. Keep it fresh: add new skills, and prove the ones your target job asks for on /skill-checks.`;
  return `${score} ${points.length > 1 ? "Do these next, in this order:" : "One thing would still help:"}\n${points.slice(0, 5).map((point, i) => `${i + 1}. ${point}`).join("\n")}${nextQuestion(profile, null) ? "\nOr say \"fill my profile with me\", and I ask you for the empty parts one by one." : ""}`;
}

/** Enough facts to write from: with less, the AI could only invent. */
export const canWriteFrom = (profile: AccountProfile, history: number) => history > 0 || profile.skills.length > 0 || [profile.bio, profile.project, profile.education].some(text => text.trim().length >= 15);
/** What the AI is asked for. Only the texts are used from its answer; its own advice is thrown away. */
export const REWRITE = "Write a better headline and a better about me text for my profile, from the facts you can see. Keep everything that is true. The headline says who I am or which job I want, and then names two or three of my listed skills that fit that job, for example: Nursing student moving into health data | Excel, SQL. If no listed skill fits, leave skills out. The about text adds facts that the old one does not say. Write about a job or study as something in the past, unless its dates say Present or end in the future. Answer with exactly two lines: the set_headline line and the set_about line.";

const SMALL = /^(?:a|an|the|and|or|of|to|into|in|on|at|for|with|as|by|from|towards?|i|am|is|are|my|me)$/;
/** "Moving to web development" and "moving into web development" say the same: such a text is not worth a student's time. */
export function saysTheSame(before: string, after: string): boolean {
  const words = (text: string) => new Set((text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}+#]+/gu) ?? []).filter(word => !SMALL.test(word)));
  const old = words(before), fresh = words(after);
  return old.size > 0 && [...fresh].filter(word => !old.has(word)).length + [...old].filter(word => !fresh.has(word)).length === 0;
}
