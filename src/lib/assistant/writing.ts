import { problemWith, sentencesOf } from "../application-agent/check";
import { roadmaps } from "../roadmaps/catalog";
import type { ProfileField } from "./task-types";

/** Ordinary words of a headline, which say what somebody aims for and claim nothing. */
const AIMS = "aspiring future junior student graduate recent intern internship seeking looking for opportunity career role entry level interested in and with moving into";

/**
 * Text the AI wrote for the profile, checked by plain code before the student sees it: a sentence with a skill, number, name,
 * praise or result that is in neither the profile nor the student's own messages is left out.
 */
export function keepTrue(field: ProfileField, text: string, known: string, skills: readonly string[]): { text: string; leftOut: number } {
  const headline = field === "headline", line = text.replace(/\s+/g, " ").trim().replace(/^["“]|["”]$/g, "");
  const context = { facts: [{ id: "f1", kind: "about" as const, text: known }], skills, shares: { highlights: 0, summary: headline ? 0 : 0.35, letter: 0 },
    job: { title: headline ? roadmaps.filter(item => item.kind === "role").map(item => item.title).join(" ") : "", company: "", description: headline ? AIMS : "" } };
  const sentences = headline ? [line] : sentencesOf(line), kept = sentences.filter(sentence => problemWith(sentence, ["f1"], "summary", context) === null);
  return { text: kept.join(" "), leftOut: sentences.length - kept.length };
}
