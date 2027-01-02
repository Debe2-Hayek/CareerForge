import { isComputing } from "../skill-fields";

/**
 * Words found in many adverts because companies describe themselves with them ("our recruitment process", "the sales
 * team"). In the demand of a career they count only where `keep` (job-titles.ts) lists them.
 */
export const GENERAL = new Set(["Recruitment", "Sales", "Budgeting", "Compliance", "Auditing", "Customer Service", "Negotiation", "Business Development", "Teaching", "Procurement", "Supply Chain", "Logistics",
  "Inventory Management", "Hospitality", "Payroll", "Accounting", "Financial Reporting", "Health and Safety", "Event Planning", "Translation", "Content Writing", "Social Media", "Nursing", "Quality Control",
  "Contract Management", "Digital Marketing"]);
/** Spoken languages stand in their own part of a profile and a CV, so they are no missing skill. */
const SPOKEN = new Set(["English", "French", "Arabic", "German", "Spanish", "Italian", "Dutch", "Portuguese", "Turkish", "Armenian"]);

/** The skills a job is really about: not the company's own words beside technical ones, and not the languages people speak. */
export function askedSkills(skills: readonly string[], title = ""): string[] {
  const real = skills.filter(skill => !SPOKEN.has(skill)), technical = real.filter(skill => !GENERAL.has(skill));
  return technical.length || isComputing(title) ? technical : real;
}
