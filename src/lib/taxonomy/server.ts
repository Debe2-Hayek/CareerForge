import "server-only";
import { cache } from "react";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { setAddedSkills } from "../added-skills";
import { retryOnce } from "../retry";
import { careerSettingSchema, courseSettingSchema, skillNameSchema } from "./input";
import { allCareers, coursesWith } from "./model";

/** Careers, skills and courses with the admins' changes, read once for each request. The added skills are then known to every matching function. */
export const readTaxonomy = cache(async (client: SupabaseClient) => {
  const [careers, skills, courses] = await Promise.all([
    retryOnce(() => client.from("career_settings").select("id,own,hidden,title,tagline,field,titles,skills,priorities").order("title").throwOnError()),
    retryOnce(() => client.from("skill_names").select("name,spellings").order("name").throwOnError()),
    retryOnce(() => client.from("course_settings").select("url,own,hidden,title,author,topic").order("updated_at", { ascending: false }).throwOnError())
  ]);
  const settings = z.array(careerSettingSchema).parse(careers.data), names = z.array(skillNameSchema).parse(skills.data), changes = z.array(courseSettingSchema).parse(courses.data);
  setAddedSkills(names);
  const all = allCareers({ careers: settings, courses: changes });
  return { settings, skills: names, courseSettings: changes, courses: coursesWith(changes), all, careers: all.filter(career => !career.hidden) };
});
export type TaxonomyView = Awaited<ReturnType<typeof readTaxonomy>>;
