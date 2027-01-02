import { detectSkills } from "./jobs/text-signals";
import type { BuilderState } from "./portfolio-site";

/**
 * The order of a modern one-column CV. For a student the degree and skills come first; after real work in the
 * field the work does. Work that has nothing to do with the field stands below the projects.
 */
export type CvSection = "education" | "skills" | "experience" | "projects" | "activities" | "languages";
type Data = Pick<BuilderState["data"], "experience" | "education">;

const FIELD = /\b(developer|engineer|programmer|analyst|administrator|devops|tester|qa|data|software|web|front[- ]?end|back[- ]?end|full[- ]?stack|it|network|security|cloud|database|ui|ux|ai|machine learning)\b/i;
const LEARNING = /\b(intern|internship|trainee|student|volunteer|assistant|tutor|apprentice|stagiaire)\b/i;
// Everybody writes that they used these; they do not make a job a computing job.
const OFFICE = /^(excel|microsoft|ms |office|word|powerpoint|google (docs|sheets))/i;

export function cvOrder({ experience, education }: Data, now = new Date()): CvSection[] {
  const inField = experience.map(item => FIELD.test(item.title) || detectSkills(item.bullets.join(" ")).some(skill => !OFFICE.test(skill)));
  const studying = education.some(item => /\b(present|now|current|ongoing|expected)\b/i.test(item.period) || [...item.period.matchAll(/\b20\d{2}\b/g)].some(([year]) => Number(year) >= now.getFullYear()));
  const worked = experience.some((item, i) => inField[i] && FIELD.test(item.title) && !LEARNING.test(item.title));
  const work: CvSection[] = !experience.length || inField.some(Boolean) ? ["experience", "projects"] : ["projects", "experience"];
  return worked && !studying ? ["skills", ...work, "education", "activities", "languages"] : ["education", "skills", ...work, "activities", "languages"];
}
