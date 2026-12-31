import type { Embed } from "../assistant/embeddings";
import { addedSkills } from "../added-skills";
import { linkSkill } from "../skill-match";
import { fieldOf, type FieldKey } from "./fields";
import type { AccountProfile } from "../account/schemas";
import { JOB_SKILLS } from "./text-signals";

export type MatchInput = { skills: string[]; meaning: string | null; goal: number | null; /** The profession the profile itself shows; used until the person chooses. */ field: FieldKey | null };

/** Level a person is ready for: 0 internship, 1 entry, 2 mid, 3 senior, 4 lead (the order used by the database). */
export function levelGoal(years: number, studying: boolean): number {
  if (years < 1) return studying ? 0 : 1;
  return years < 3 ? 1 : years < 6 ? 2 : 3;
}

/**
 * What the search needs to know about a person. Skills include those a listed skill clearly shows (Next.js shows React).
 * The profile text becomes 64 numbers on our own server; it is not stored and no outside service sees it.
 */
export function matchInput(profile: AccountProfile, roles: string[], years: number | null, embed: Embed | null): MatchInput {
  const shown = [...JOB_SKILLS, ...addedSkills().map(skill => skill.name)].filter(skill => { const link = linkSkill(skill, profile.skills); return link && link.relation !== "related"; });
  const skills = [...new Map([...profile.skills, ...shown].map(skill => [skill.toLowerCase(), skill])).values()];
  const about = [profile.headline, profile.headline, ...roles, profile.skills.join(", "), profile.education, profile.project].filter(text => text.trim()).join(". ");
  const studying = /\b(student|undergraduate|class of|expected|graduating)\b/i.test(`${profile.headline} ${profile.education}`);
  const field = fieldOf([profile.headline, ...roles].join(". "), profile.education);
  return { skills, field: field === "other" ? null : field, meaning: embed && about ? `[${[...embed(about.slice(0, 1500))].map(value => value.toFixed(4)).join(",")}]` : null, goal: about ? levelGoal(years ?? 0, studying) : null };
}
