import { failure, json } from "../account/http";
import { privateWriteLimit } from "../account/attempt-limit";
import { readBoundedJson } from "../account/request-body";
import { getRoadmap } from "../roadmaps/catalog";
import { openCourses } from "../roadmaps/open-catalog";
import { builtInSkill } from "../jobs/text-signals";
import { canonicalSkill } from "../skill-match";
import { careerInputSchema, courseInputSchema, spellingsSchema, type CareerInput, type CourseInput, type SkillName, type Suggestions } from "../taxonomy/input";
import { AdminError, adminGuard } from "./handlers";

export type TaxonomyAccess = {
  saveCareer(id: string | null, input: CareerInput, title: string | null): Promise<string>;
  deleteCareer(id: string, title: string | null): Promise<void>;
  suggestions(titles: string[]): Promise<Suggestions>;
  /** Returns how many open jobs now carry the skill. */
  saveSkill(input: SkillName): Promise<number>;
  deleteSkill(name: string, everywhere: boolean): Promise<void>;
  inJobs(words: string[]): Promise<{ jobs: number; titles: string[] }>;
  saveCourse(input: CourseInput, title: string | null): Promise<void>;
  deleteCourse(url: string, title: string | null): Promise<void>;
};
const bad = (message: string) => new AdminError("INVALID_INPUT", message, 400);
const careerId = /^[a-z0-9-]{1,60}$/;
const listed = (url: string) => openCourses.find(course => course.url === url)?.title ?? null;
const words = (value: unknown) => Array.isArray(value) ? value.filter((word): word is string => typeof word === "string").map(word => word.trim()).filter(word => word.length > 1 && word.length <= 60) : [];

/** A new spelling must not already mean another skill, or one word would count for two. */
export function checkSkill({ name, spellings }: SkillName): SkillName {
  const known = builtInSkill(name);
  if (known && known.toLowerCase() !== name.toLowerCase()) throw bad(`CareerForge already knows this as ${known}. Add spellings to ${known} instead.`);
  for (const word of spellings) {
    const other = builtInSkill(word) ?? canonicalSkill(word);
    if (other.toLowerCase() !== name.toLowerCase() && (builtInSkill(word) || other !== word)) throw bad(`"${word}" already means ${other}.`);
  }
  return { name: known ?? name, spellings };
}
function checkCareer(id: string | null, input: CareerInput): string | null {
  const roadmap = id ? getRoadmap(id) : undefined, builtIn = roadmap?.kind === "role";
  if (input.own === builtIn || (!input.own && !builtIn)) throw new AdminError("NOT_FOUND", "This career no longer exists. Reload the page.", 404);
  if (!input.own) {
    const topics = new Set(roadmap!.sections.flatMap(section => section.topics.map(topic => topic.id)));
    if (Object.keys(input.priorities).some(topic => !topics.has(topic))) throw bad("A topic of this career no longer exists. Reload the page.");
  }
  return builtIn ? roadmap!.title : null;
}

/** /api/v1/admin/taxonomy/{careers|skills|courses}: PUT saves, DELETE removes or puts back. POST to careers or skills looks into the current job adverts and changes nothing. */
export function taxonomyHandlers(authorize: () => Promise<{ userId: string; taxonomy: TaxonomyAccess } | null>, limit: typeof privateWriteLimit = privateWriteLimit) {
  const guarded = adminGuard(authorize, limit);
  const run = (request: Request, kind: string, work: (access: TaxonomyAccess, body: Record<string, unknown>) => Promise<unknown>) => guarded(request, true, async ({ taxonomy }) => {
    if (!["careers", "skills", "courses"].includes(kind)) return failure("NOT_FOUND", "There is no such list.", 404);
    const body = await readBoundedJson(request, 24000);
    if (!body || typeof body !== "object" || Array.isArray(body)) return failure("INVALID_INPUT", "Check the fields.", 400);
    return json(await work(taxonomy, body as Record<string, unknown>));
  });
  const parsed = <T,>(result: { success: true; data: T } | { success: false; error: { issues: { message: string }[] } }) => { if (!result.success) throw bad(result.error.issues[0]?.message ?? "Check the fields."); return result.data; };
  return {
    PUT: (request: Request, kind: string) => run(request, kind, async (access, body) => {
      if (kind === "careers") {
        const { id = null, ...rest } = body as { id?: unknown };
        if (id !== null && (typeof id !== "string" || !careerId.test(id))) throw bad("Choose a career.");
        const input = parsed(careerInputSchema.safeParse(rest)), title = checkCareer(id, input);
        return { id: await access.saveCareer(id, { ...input, skills: input.skills.map(skill => ({ ...skill, name: canonicalSkill(skill.name) })) }, title) };
      }
      if (kind === "skills") return { jobs: await access.saveSkill(checkSkill(parsed(spellingsSchema.safeParse(body)))) };
      const input = parsed(courseInputSchema.safeParse(body)), title = listed(input.url);
      if (input.own && title) throw bad("This course is already in the list.");
      if (!input.own && !title) throw new AdminError("NOT_FOUND", "This course is not in the list.", 404);
      await access.saveCourse(input, title);
      return { ok: true };
    }),
    DELETE: (request: Request, kind: string) => run(request, kind, async (access, body) => {
      const { id } = body;
      if (typeof id !== "string" || !id || id.length > 1000) throw bad("Choose what to remove.");
      if (kind === "careers") await access.deleteCareer(id, getRoadmap(id)?.title ?? null);
      else if (kind === "skills") await access.deleteSkill(id, builtInSkill(id) === null);
      else await access.deleteCourse(id, listed(id));
      return { ok: true };
    }),
    POST: (request: Request, kind: string) => run(request, kind, async (access, body) => {
      const list = words(body.words);
      if (!list.length || list.length > 16 || kind === "courses") throw bad("Type at least one word of two letters or more.");
      return kind === "careers" ? access.suggestions(list) : access.inJobs(list);
    })
  };
}
