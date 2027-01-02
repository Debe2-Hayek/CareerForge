import type { CandidateInput } from "@/lib/cv-analysis/score";
import { builderDataSchema, type BuilderState } from "@/lib/portfolio-site";
import { sameSkill } from "@/lib/skill-match";
import type { AgentFact, CvData } from "./model";

/** The builder starts with an invented person. Her CV is nobody's CV. */
const EXAMPLE_EMAIL = "sara.khoury@email.com";
type Record_ = { role: string; company: string; period: string; description: string };
type Degree = { degree: string; institution: string; period: string };
export type ProfileParts = { name: string; email: string; location: string; headline: string; bio: string; project: string; skills: string[]; languages: string[]; experience: Record_[]; education: Degree[] };

/** The CV made in CV & Portfolio, or null when there is none of the student's own. */
export function ownCv(draft: BuilderState | null): CvData | null {
  if (!draft || draft.data.email.trim().toLowerCase() === EXAMPLE_EMAIL) return null;
  const { experience, projects, education, activities, summary } = draft.data;
  return experience.length || projects.length || education.length || activities.length || summary.trim() ? draft.data : null;
}

const sentences = (text: string) => text.split(/\n+|(?<=[.!?])\s+(?=\p{Lu})/u).map(part => part.replace(/^[\s•*-]+/, "").trim()).filter(Boolean).slice(0, 12);
const cut = (value: string, max = 200) => value.trim().slice(0, max);

/** A first CV from the saved profile, for a student who has not made one. */
export function cvFromProfile(profile: ProfileParts): CvData {
  const [title, ...rest] = profile.project.split(/(?<=[.:!?])\s+/);
  const project = profile.project.trim() && { name: rest.length && title.length <= 80 ? title.replace(/[.:]$/, "") : "Featured project", description: cut(rest.length && title.length <= 80 ? rest.join(" ") : profile.project, 4000) };
  return builderDataSchema.parse({
    name: cut(profile.name), role: cut(profile.headline), summary: cut(profile.bio, 4000), email: cut(profile.email), location: cut(profile.location),
    experience: profile.experience.slice(0, 20).map(item => ({ company: cut(item.company), title: cut(item.role), period: cut(item.period), bullets: sentences(item.description).map(text => cut(text, 4000)) })),
    education: profile.education.slice(0, 12).map(item => ({ school: cut(item.institution), degree: cut(item.degree), period: cut(item.period) })),
    skills: profile.skills.slice(0, 60).map(skill => cut(skill)), languages: profile.languages.slice(0, 20).map(item => cut(item)), projects: project ? [project] : []
  });
}

const key = (value: string) => value.normalize("NFKD").replace(/\p{M}+/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** What the CV says beyond the profile, so the agent knows both. An entry that is in both is told once, in the longer form. */
export function withCv(cv: CvData, profile: { candidate: CandidateInput; facts: Omit<AgentFact, "id">[] }): { candidate: CandidateInput; facts: Omit<AgentFact, "id">[] } {
  const { candidate } = profile;
  const facts = [...profile.facts];
  const add = (kind: AgentFact["kind"], raw: string, match: (text: string) => boolean) => {
    const text = raw.replace(/\s+/g, " ").trim().slice(0, 900);
    if (!text) return;
    const at = facts.findIndex(fact => fact.kind === kind && match(key(fact.text)));
    if (at < 0) facts.push({ kind, text }); else if (text.length > facts[at].text.length) facts[at] = { kind, text };
  };
  for (const item of [...cv.experience, ...cv.activities]) if (item.title.trim() || item.company.trim()) {
    const [title, company] = [key(item.title), key(item.company)];
    add("experience", `${[item.title, item.company].filter(part => part.trim()).join(" at ")}${item.period ? `, ${item.period}` : ""}. ${item.bullets.join(" ")}`, text => !!title && !!company && text.startsWith(`${title} at ${company}`));
  }
  for (const item of cv.education) if (item.degree.trim() || item.school.trim()) add("education", `${[item.degree, item.school, item.period].filter(part => part.trim()).join(", ")}.${item.details ? ` ${item.details}` : ""}`, text => !!key(item.school) && text.includes(key(item.school)) && text.includes(key(item.degree)));
  for (const item of cv.projects) if (item.description.trim()) add("project", `Project: ${item.name}. ${item.description}`, text => !!key(item.name) && text.includes(key(item.name)));
  if (cv.summary.trim()) add("about", cv.summary, () => false);
  for (const item of cv.languages) { const [name] = item.split(/[(:,–-]/); if (name.trim()) add("language", `Language: ${item}`, text => text.startsWith(`language ${key(name)}`)); }
  const extra = cv.skills.filter((skill, i) => skill.trim() && !candidate.skills.some(own => sameSkill(own.name, skill)) && cv.skills.findIndex(other => sameSkill(other, skill)) === i);
  for (const skill of extra) facts.push({ kind: "skill", text: `Skill: ${skill.trim()} (Self-declared)` });
  return { candidate: { ...candidate, headline: candidate.headline || cv.role, skills: [...candidate.skills, ...extra.map(name => ({ name: name.trim(), status: "self_declared" as const }))] }, facts };
}
