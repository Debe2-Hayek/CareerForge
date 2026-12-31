import { z } from "zod";
import { jobModes, levelLabels, regionLabels, type LevelKey, type RegionKey } from "../jobs/display";
import { canonicalSkill, linkSkill } from "../skill-match";
import { ENOUGH, type SkillDemand } from "./demand-view";
import { careersOf, careerTitles, titleRule } from "./job-titles";
import { skillCoversTopic, type CareerTopic } from "./score";

/**
 * How often each skill appears in the current listings of a career (report FR-4.3): plain counting over CareerForge's own
 * job catalogue, never a claim about the whole labour market. The page itself needs only demand-view.ts.
 */

const SHOWN = 12;
/** One employer with thirty similar adverts must not decide what a career asks for. */
const PER_COMPANY = 5;
/** Where a skill is taught when no roadmap has its name in the title. */
export const TAUGHT: Record<string, string> = { GCP: "google-cloud", "Machine Learning": "machine-learning", Cybersecurity: "cyber-security", "UI/UX": "ux-design", Figma: "ux-design", "Data Analysis": "data-analyst", "REST APIs": "api-design", "CI/CD": "devops", PostgreSQL: "postgresql-dba", MySQL: "sql", Compliance: "grc-analyst", Auditing: "grc-analyst" };

/**
 * Words found in many adverts because companies describe themselves with them ("our recruitment process", "the sales
 * team"). They count only in the careers that list them in `keep` (job-titles.ts).
 */
const GENERAL = new Set(["Recruitment", "Sales", "Budgeting", "Compliance", "Auditing", "Customer Service", "Negotiation", "Business Development", "Teaching", "Procurement", "Supply Chain", "Logistics",
  "Inventory Management", "Hospitality", "Payroll", "Accounting", "Financial Reporting", "Health and Safety", "Event Planning", "Translation", "Content Writing", "Social Media", "Nursing", "Quality Control",
  "Contract Management", "Digital Marketing"]);

export type ListingRow = { title: string; company: string; skills: string[]; region: string | null; work_mode: string | null; experience_level: string | null };
type Listing = { role: string; company: string; skills: string[]; region: string | null; mode: string | null; level: string | null };
export type ListingsByCareer = Record<string, Listing[]>;

/** A career an admin added: the words of its job titles, and its skills, which always count. */
export type AddedCareer = { id: string; titles: string[]; skills: string[] };

/** Sorts listings into careers. Listings without any detected skill are left out: nothing is known about what they ask for. */
export function groupListings(rows: ListingRow[], added: readonly AddedCareer[] = []): ListingsByCareer {
  const careers: ListingsByCareer = {}, own = added.map(career => ({ ...career, match: titleRule(career.titles) }));
  for (const row of rows) if (row.skills.length) for (const { id: career, keep } of [...careersOf(row.title).map(id => ({ id, keep: careerTitles[id].keep })), ...own.filter(item => item.match.test(row.title)).map(({ id, skills }) => ({ id, keep: skills }))]) {
    const company = row.company.trim().toLowerCase();
    (careers[career] ??= []).push({ role: `${company}|${row.title.trim().toLowerCase()}`, company, skills: row.skills.filter(skill => !GENERAL.has(skill) || keep?.includes(skill)), region: row.region, mode: row.work_mode, level: row.experience_level });
  }
  return careers;
}

const regions = Object.keys(regionLabels) as [RegionKey, ...RegionKey[]], levels = Object.keys(levelLabels) as [LevelKey, ...LevelKey[]];
export const demandFiltersSchema = z.object({ region: z.enum(regions).optional(), mode: z.enum(jobModes).optional(), level: z.enum(levels).optional() }).strict();
export type DemandFilters = z.infer<typeof demandFiltersSchema>;

type Career = { id: string; topics: Pick<CareerTopic, "title" | "href">[]; /** Where to learn a skill, for a career without a roadmap; the technology rules below do not fit it. */ learn?: (skill: string) => string | null };

/**
 * The same job of one company, posted in ten cities, counts once, and a company counts at most five jobs. `roadmaps` are
 * all roadmaps: they name a sister career and teach what this career's own roadmap does not.
 */
export function skillDemand(listings: ListingsByCareer, career: Career, filters: DemandFilters, profile: string[], roadmaps: readonly { id: string; kind: string; title: string }[]): SkillDemand {
  const pick = (id: string) => (listings[id] ?? []).filter(job => (!filters.region || job.region === filters.region) && (!filters.mode || job.mode === filters.mode) && (!filters.level || job.level === filters.level));
  const once = (jobs: Listing[]) => {
    const roles = new Set<string>(), perCompany = new Map<string, number>();
    return jobs.filter(job => {
      const before = perCompany.get(job.company) ?? 0;
      if (roles.has(job.role) || before >= PER_COMPANY) return false;
      roles.add(job.role); perCompany.set(job.company, before + 1);
      return true;
    });
  };
  const own = once(pick(career.id)), near = careerTitles[career.id]?.near;
  const both = near && own.length < ENOUGH ? once([...own, ...pick(near)]) : own;
  const added = near && both.length > own.length ? { title: roadmaps.find(item => item.id === near)?.title ?? near, own: own.length } : null;
  const counts = new Map<string, number>();
  for (const job of both) for (const skill of new Set(job.skills)) counts.set(skill, (counts.get(skill) ?? 0) + 1);
  const learn = (skill: string) => {
    // Only the skill's own name counts here: knowing React also shows JavaScript, but React is not learned in the JavaScript topic.
    const topic = career.topics.find(item => skillCoversTopic(skill, item.title) || skillCoversTopic(canonicalSkill(skill), item.title));
    if (topic) return topic.href;
    if (career.learn) return career.learn(skill);
    // The shortest title is the roadmap about the skill itself.
    const own = roadmaps.filter(item => item.kind === "skill" && skillCoversTopic(skill, item.title)).sort((a, b) => a.title.length - b.title.length)[0]?.id ?? TAUGHT[skill];
    return own && own !== career.id ? `/learning-roadmap/${own}` : null;
  };
  const skills = [...counts].filter(([, jobs]) => jobs > 1 || both.length < ENOUGH).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, SHOWN).map(([name, jobs]) => {
    const link = linkSkill(name, profile);
    return { name, jobs, percent: both.length >= ENOUGH ? Math.round(jobs / both.length * 100) : null, have: link && link.relation !== "related" ? link.via : null, href: learn(name) };
  });
  return { jobs: both.length, companies: new Set(both.map(job => job.company)).size, added, skills };
}
