import type { AccountProfile } from "@/lib/account/schemas";
import { cvFromProfile, ownCv, type ProfileParts } from "@/lib/application-agent/cv-source";
import { formatHistoryDate, formatHistoryPeriod } from "@/lib/profile-history-format";
import type { EducationRecord, ExperienceRecord } from "@/lib/profile-history";
import { builderStateSchema, type BuilderState } from "@/lib/portfolio-site";

/** What a CV can be made from, and what would make it better. `ready` is false while there is too little to put on a page. */
export type ProfileCv = { ready: boolean; cv: BuilderState["data"]; notes: string; has: string[]; missing: { what: string; href: string }[] };
type Dates = Pick<ExperienceRecord, "startDate" | "endDate" | "isCurrent">;

/** Dates as a CV shows them. A date the student did not give is left out; a CV never says "not provided". */
export function cvPeriod(item: Dates): string {
  if (item.startDate && (item.endDate || item.isCurrent)) return formatHistoryPeriod(item);
  const only = item.startDate ?? item.endDate;
  return only ? formatHistoryDate(only) : item.isCurrent ? "Present" : "";
}

const count = (number: number, one: string, many = `${one}s`) => number ? [`${number} ${number === 1 ? one : many}`] : [];

export function profileCv({ profile, email, education, experience, languages }: { profile: AccountProfile; email: string; education: Pick<EducationRecord, "degree" | "institution" | keyof Dates>[]; experience: Pick<ExperienceRecord, "role" | "company" | "description" | keyof Dates>[]; languages: string[] }): ProfileCv {
  const parts: ProfileParts = {
    name: profile.name, email, location: profile.location, headline: profile.headline, bio: profile.bio, project: profile.project, skills: profile.skills, languages,
    experience: experience.map(item => ({ role: item.role, company: item.company, period: cvPeriod(item), description: item.description })),
    // Only the one-line summary: better on the CV as it is than missing.
    education: education.length ? education.map(item => ({ degree: item.degree, institution: item.institution, period: cvPeriod(item) })) : profile.education.trim() ? [{ degree: profile.education, institution: "", period: "" }] : []
  };
  const cv = cvFromProfile(parts);
  const missing = [
    !profile.name.trim() && { what: "your name", href: "/account#account-name" },
    !profile.headline.trim() && { what: "the role you want", href: "/account#account-headline" },
    !profile.bio.trim() && { what: "a few lines about you", href: "/account#account-bio" },
    !cv.education.length && { what: "your education", href: "/account/history" },
    !cv.experience.length && !cv.projects.length && { what: "a project or a job", href: "/account#account-project" },
    cv.skills.length < 3 && { what: "three skills", href: "/account#account-skills" }
  ].filter(item => !!item);
  const say = (text: string) => text.trim() && (/[.!?]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`);
  const notes = [
    profile.name.trim() && `My name is ${profile.name.trim()}.`, say(profile.headline), profile.location.trim() && `I live in ${profile.location.trim()}.`, say(profile.bio),
    ...parts.experience.map(item => say(`${item.role} at ${item.company}${item.period ? `, ${item.period}` : ""}${item.description ? `: ${item.description}` : ""}`)),
    ...parts.education.map(item => say([item.degree, item.institution, item.period].filter(Boolean).join(", "))),
    profile.project.trim() && say(`Project: ${profile.project}`), profile.skills.length > 0 && `I know ${profile.skills.join(", ")}.`, languages.length > 0 && `Languages: ${languages.join(", ")}.`
  ].filter(Boolean).join("\n").slice(0, 8000);
  return {
    ready: !!profile.name.trim() && (cv.education.length > 0 || cv.experience.length > 0 || cv.projects.length > 0 || cv.skills.length >= 3), cv, notes, missing,
    has: [...count(cv.education.length, "degree"), ...count(cv.experience.length, "job"), ...count(cv.projects.length, "project"), ...count(cv.skills.length, "skill"), ...count(cv.languages.length, "language")]
  };
}

/** The new CV in the builder. Colours, style and photo of the one before stay; its words do not. */
export function builderStateFrom({ cv, notes }: Pick<ProfileCv, "cv" | "notes">, before: BuilderState | null): BuilderState {
  const own = ownCv(before) ? before! : null;
  return builderStateSchema.parse({ ...own, notes, data: cv });
}
