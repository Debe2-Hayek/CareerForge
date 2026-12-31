import "server-only";
import { z } from "zod";
import { suggestionsSchema } from "../taxonomy/input";
import type { TaxonomyAccess } from "./taxonomy-handlers";

const inJobs = z.object({ jobs: z.number(), titles: z.array(z.string()) });
/** The database functions of 202612310002_admin_taxonomy.sql. Each checks the role and writes the action log. */
export const taxonomyAccess = (call: (name: string, values?: object) => Promise<unknown>): TaxonomyAccess => ({
  async saveCareer(id, input, title) { return z.string().parse(await call("save_career", { p_id: id, p: input, p_title: title })); },
  async deleteCareer(id, title) { await call("delete_career", { p_id: id, p_title: title }); },
  async suggestions(titles) { return suggestionsSchema.parse(await call("career_suggestions", { p_titles: titles })); },
  async saveSkill({ name, spellings }) { return z.number().parse(await call("save_skill", { p_name: name, p_spellings: spellings })); },
  async deleteSkill(name, everywhere) { await call("delete_skill", { p_name: name, p_everywhere: everywhere }); },
  async inJobs(words) { return inJobs.parse(await call("skill_in_jobs", { p_words: words })); },
  async saveCourse({ url, ...input }, title) { await call("save_course", { p_url: url, p: input, p_title: title }); },
  async deleteCourse(url, title) { await call("delete_course", { p_url: url, p_title: title }); }
});
