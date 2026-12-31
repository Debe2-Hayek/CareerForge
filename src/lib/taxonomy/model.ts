import { fieldLabels, type FieldKey } from "../jobs/fields";
import { TAUGHT } from "../career-analysis/demand";
import { topicPriority, type Priority } from "../career-analysis/score";
import { roadmaps, roleRoadmaps } from "../roadmaps/catalog";
import { searchCourses, type OpenCourse } from "../roadmaps/open-catalog";
import { canonicalSkill } from "../skill-match";
import type { CareerSetting, CourseSetting } from "./input";

/** The admins' changes laid over the built-in lists. */
export type Taxonomy = { careers: CareerSetting[]; courses: CourseSetting[] };

export type CareerSource = {
  id: string; title: string; area: string; tagline: string; hidden: boolean;
  /** Whether a learning roadmap with this id exists. A career an admin added has skills, but no roadmap of its own. */
  roadmap: boolean;
  /** Words in a job title, for a career an admin added; built-in careers have their rules in job-titles.ts. */
  titles: string[];
  sections: { id: string; title: string; topics: { id: string; title: string; kind: string; priority: Priority; href: string | null }[] }[];
};

/** Where CareerForge teaches a skill: a roadmap with its name, else its free courses, else nowhere (null). */
export function learnSkill(skill: string, courses?: readonly OpenCourse[]): string | null {
  // An accountant's auditing is not taught by the security compliance roadmap, where the technology careers point.
  const name = canonicalSkill(skill), taught = TAUGHT[name] === "grc-analyst" ? undefined : TAUGHT[name], roadmap = roadmaps.find(item => item.id === taught) ?? roadmaps.find(item => item.title.toLowerCase() === name.toLowerCase());
  if (roadmap) return `/learning-roadmap/${roadmap.id}`;
  return searchCourses({ query: name, courses }).length ? `/learning-roadmap/courses?q=${encodeURIComponent(name)}` : null;
}
const slug = (name: string) => `skill-${name.toLowerCase().replace(/\+/g, "p").replace(/#/g, "sharp").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "")}`;

/** Every career with the admins' changes applied, the hidden ones included (they are marked). */
export function allCareers({ careers, courses }: Taxonomy): CareerSource[] {
  const settings = new Map(careers.map(item => [item.id, item])), list = coursesWith(courses);
  const added = (setting: CareerSetting) => setting.skills.map(skill => ({ id: slug(skill.name), title: skill.name, kind: "core", priority: skill.priority, href: learnSkill(skill.name, list) }));
  const builtIn = roleRoadmaps.map((roadmap): CareerSource => {
    const setting = settings.get(roadmap.id);
    return {
      id: roadmap.id, title: roadmap.title, area: roadmap.area, tagline: roadmap.tagline, hidden: setting?.hidden ?? false, roadmap: true, titles: [],
      sections: [...roadmap.sections.map((section, index) => ({ id: section.id, title: section.title, topics: section.topics.map(topic => ({
        id: topic.id, title: topic.title, kind: topic.kind, priority: setting?.priorities[topic.id] ?? topicPriority(topic.kind, index, roadmap.sections.length), href: `/learning-roadmap/${roadmap.id}?topic=${topic.id}` })) })),
        ...(setting?.skills.length ? [{ id: "added-skills", title: "Also asked for", topics: added(setting) }] : [])]
    };
  });
  const own = careers.filter(item => item.own).map((setting): CareerSource => ({
    id: setting.id, title: setting.title!, area: setting.field!, tagline: setting.tagline!, hidden: setting.hidden, roadmap: false, titles: setting.titles, sections: [{ id: "skills", title: fieldLabels[setting.field as FieldKey] ?? "Skills", topics: added(setting) }]
  }));
  return [...builtIn, ...own];
}

/** The course list without the hidden ones, the added ones first. */
export function coursesWith(settings: readonly CourseSetting[]): OpenCourse[] {
  const known = new Set(settings.map(item => item.url));
  return [...settings.filter(item => item.own && !item.hidden).map(item => ({ topic: item.topic!, title: item.title!, by: item.author ?? "", url: item.url })), ...searchCourses({ mixed: false }).filter(course => !known.has(course.url))];
}
