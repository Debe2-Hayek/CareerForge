import type { AccountProfile } from "@/lib/account/schemas";
import type { DraftEducation, DraftExperience, ProfileAutofill } from "@/lib/ai/profile-autofill";
import type { BuilderState } from "@/lib/portfolio-site";

/*
 * What a finished CV knows that My profile does not. No AI: the builder keeps its facts in fields already.
 * The result has the same shape as the AI's suggestions, so the student reviews both on the same screen.
 */
type CvData = BuilderState["data"];
export type KnownProfile = { profile: AccountProfile; education: { institution: string; degree: string }[]; experience: { company: string; role: string }[] };

/** The builder opens with an invented person. None of these may ever reach a real profile, not even one left over. */
export const EXAMPLE = {
  email: "sara.khoury@email.com", role: "Front-End Developer", summary: "Front-end engineer who ships fast, accessible interfaces at scale.", location: "Open to remote",
  jobs: ["Google|Front-End Engineer|2 years", "Beirut startup|Front-End Intern|1 year"], projects: ["Weather App", "E-commerce Site"], skills: ["React", "Next.js", "TypeScript", "CSS", "Figma"]
} as const;
const PLACEHOLDERS = /^(new skill|your name|company|job title|role|school|degree|new project|project name|add text|organi[sz]ation|title|period)$/i;

const MONTHS: [RegExp, number][] = [[/^jan/, 1], [/^f[eé]/, 2], [/^mar/, 3], [/^a[pv]r/, 4], [/^ma[iy]/, 5], [/^(jun|juin)/, 6], [/^jui?l/, 7], [/^a(ug|o[uû])/, 8], [/^sep/, 9], [/^oct/, 10], [/^nov/, 11], [/^d[eé]c/, 12]];
const monthOf = (word: string | undefined) => word ? MONTHS.find(([name]) => name.test(word.toLowerCase()))?.[1] ?? null : null;

/** "Sep 2022 – Jun 2026" as dates. A year without a month stays words: it is never stored as January. */
export function readPeriod(period: string): Pick<DraftEducation, "startDate" | "endDate" | "isCurrent" | "years"> {
  const years = period.trim(), isCurrent = /\b(present|now|current|ongoing|today|pr[eé]sent|aujourd)/i.test(years);
  const points = [...years.matchAll(/(?:(\p{L}{3,10})\.?,?\s+)?(?:(\d{1,2})\s*[/.]\s*)?\b((?:19|20)\d{2})\b/gu)].map(([, word, number, year]) => {
    const month = monthOf(word) ?? (number && +number >= 1 && +number <= 12 ? +number : null);
    return month ? `${year}-${String(month).padStart(2, "0")}-01` : null;
  });
  // One single point does not say whether it is the start or the end.
  if (points.length > 2 || (points.length < 2 && !isCurrent)) return { startDate: null, endDate: null, isCurrent, years };
  const startDate = points[0] ?? null, endDate = isCurrent ? null : points[1] ?? null;
  return startDate && endDate && endDate < startDate ? { startDate: null, endDate: null, isCurrent, years } : { startDate, endDate, isCurrent, years };
}

const key = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** The same name, also when one of them is the longer form ("LAU Byblos" and "LAU"). */
const alike = (a: string, b: string) => { const x = key(a), y = key(b); return x === y || (Math.min(x.length, y.length) >= 3 && (` ${x} `.includes(` ${y} `) || ` ${y} `.includes(` ${x} `))); };
const real = (text: string | undefined, max: number) => { const value = (text ?? "").replace(/\s+/g, " ").trim(); return value && !PLACEHOLDERS.test(value) ? value.slice(0, max).trim() : ""; };
/** Long text ends with a whole sentence. */
const whole = (text: string, max: number) => { if (text.length <= max) return text; const cut = text.slice(0, max), end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? ")); return end > max / 3 ? cut.slice(0, end + 1) : cut.slice(0, cut.lastIndexOf(" ")); };

/** Null while the builder still shows the example person. */
export function fromCv(cv: CvData, known: KnownProfile): ProfileAutofill | null {
  if (cv.email.trim().toLowerCase() === EXAMPLE.email) return null;
  const jobs = cv.experience.filter(item => !EXAMPLE.jobs.includes(`${item.company}|${item.title}|${item.period}` as never));
  // Example jobs still on the page: the other words that belong to them are left out as well.
  const untouched = cv.summary.startsWith(EXAMPLE.summary), leftover = untouched || jobs.length < cv.experience.length;
  const skills = cv.skills.length === EXAMPLE.skills.length && cv.skills.every((skill, i) => skill === EXAMPLE.skills[i]) ? [] : cv.skills;

  const education = cv.education.flatMap((item): DraftEducation[] => {
    const institution = real(item.school, 160), degree = real(item.degree, 160);
    if (!institution || !degree || known.education.some(have => alike(have.institution, institution) && alike(have.degree, degree))) return [];
    return [{ institution, degree, ...readPeriod(item.period) }];
  });
  const experience = jobs.flatMap((item): DraftExperience[] => {
    const company = real(item.company, 160), role = real(item.title, 160);
    if (!company || !role || known.experience.some(have => alike(have.company, company) && alike(have.role, role))) return [];
    return [{ company, role, description: whole(item.bullets.map(line => real(line, 2000)).filter(Boolean).join("\n"), 2000), ...readPeriod(item.period) }];
  });
  // A one-line summary is not news when the same degree is in the profile already, with its dates.
  const first = cv.education.find(item => real(item.school, 160) && real(item.degree, 160) && !known.education.some(have => alike(have.institution, item.school) && alike(have.degree, item.degree)));
  const project = cv.projects.find(item => real(item.name, 120) && !EXAMPLE.projects.includes(item.name as never));
  const location = real(cv.location, 120);
  const unique = [...new Map(skills.map(skill => real(skill, 60)).filter(Boolean).map(skill => [skill.toLowerCase(), skill])).values()];
  return {
    profile: {
      name: real(cv.name, 100), headline: leftover && cv.role === EXAMPLE.role ? "" : real(cv.role, 160), location: location === EXAMPLE.location ? "" : location,
      bio: untouched ? "" : whole(real(cv.summary, 4000), 1000),
      education: first ? `${real(first.degree, 160)}, ${real(first.school, 160)}`.slice(0, 240) : "",
      project: project ? whole([real(project.name, 120), real(project.description, 4000)].filter(Boolean).join(": "), 1000) : "",
      skills: unique.slice(0, 40)
    },
    education, experience, languages: cv.languages.map(item => real(item, 60)).filter(Boolean).slice(0, 10), removed: []
  };
}

/** What would be new in the profile: empty fields that can be filled, new skills and new records. Other wording of a filled field does not count. */
export function newDetails(found: ProfileAutofill | null, profile: AccountProfile): string[] {
  if (!found) return [];
  const fields = (["name", "headline", "location", "bio", "education", "project"] as const).filter(field => found.profile[field] && !profile[field].trim());
  const skills = found.profile.skills.filter(skill => !profile.skills.some(have => have.trim().toLowerCase() === skill.toLowerCase()));
  return [...fields, ...skills.map(skill => `skill ${skill.toLowerCase()}`), ...found.education.map(item => `degree ${key(item.institution)} ${key(item.degree)}`), ...found.experience.map(item => `job ${key(item.company)} ${key(item.role)}`)];
}
