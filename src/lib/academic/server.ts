import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { profileFromRow, type AccountProfile } from "@/lib/account/schemas";
import { analyseCareers } from "@/lib/career-analysis/server";
import { readTaxonomy } from "@/lib/taxonomy/server";
import { signedInClient } from "@/lib/cv-analysis/server";
import type { LearningSnapshot } from "@/lib/learning/api";
import { readLearningSnapshot } from "@/lib/learning/server";
import { AcademicError, type AcademicAccess } from "./handlers";
import { courseSchema, degreeProgress, planSchema, recommendCourses, type Course, type CourseFields, type DegreePlan } from "./model";

const planColumns = "program,institution,required_credits,scale,pass_mark,repeat_rule,target_career,term_credits,summer_credits,revision";
const courseColumns = "id,revision,code,name,credits,status,grade,term,kind,teaches,requires,offered";
type Row = Record<string, unknown>;
const planFrom = (row: Row): DegreePlan & { revision: string } => ({
  ...planSchema.parse({ program: row.program, institution: row.institution, requiredCredits: Number(row.required_credits), scale: row.scale, passMark: Number(row.pass_mark), repeatRule: row.repeat_rule, targetCareer: row.target_career, termCredits: Number(row.term_credits), summerCredits: Number(row.summer_credits) }), revision: z.uuid().parse(row.revision)
});
function courseFrom({ id, revision, ...fields }: Row): Course {
  return { ...courseSchema.parse({ ...fields, credits: Number(fields.credits) }), id: z.uuid().parse(id), revision: z.uuid().parse(revision) };
}
const planRow = (plan: DegreePlan) => ({ program: plan.program, institution: plan.institution, required_credits: plan.requiredCredits, scale: plan.scale, pass_mark: plan.passMark, repeat_rule: plan.repeatRule, target_career: plan.targetCareer, term_credits: plan.termCredits, summer_credits: plan.summerCredits });
const changed = () => new AcademicError("CONFLICT", "This changed in another tab. Reload the page and try again.", 409);
function refuse(error: { code?: string; message?: string }): never {
  if (error.code === "23505") throw new AcademicError("DUPLICATE", "You already have this course in the same term.", 409);
  if (error.code === "P0001" && error.message === "COURSE_LIMIT_REACHED") throw new AcademicError("LIMIT", "A plan holds up to 200 courses. Remove some first.", 409);
  if (error.code === "23514") throw new AcademicError("INVALID_INPUT", "Check the values and try again.", 400);
  throw new Error("Planner storage unavailable");
}

export function academicStore(client: SupabaseClient, userId: string): Omit<AcademicAccess, "overview"> {
  const readPlan = async () => {
    const { data, error } = await client.from("degree_plans").select(planColumns).eq("user_id", userId).maybeSingle();
    if (error) refuse(error);
    return data ? planFrom(data) : null;
  };
  return {
    userId, plan: readPlan,
    async courses() {
      const { data, error } = await client.from("plan_courses").select(courseColumns).eq("user_id", userId).order("created_at").order("id").limit(200);
      if (error) refuse(error);
      return (data ?? []).map(courseFrom);
    },
    async add(courses: CourseFields[]) {
      const { data, error } = await client.from("plan_courses").insert(courses.map(course => ({ ...course, user_id: userId }))).select(courseColumns);
      if (error) refuse(error);
      return (data ?? []).map(courseFrom);
    },
    async update(id, revision, course) {
      const { data, error } = await client.from("plan_courses").update(course).eq("user_id", userId).eq("id", id).eq("revision", revision).select(courseColumns).maybeSingle();
      if (error) refuse(error);
      if (!data) throw changed();
      return courseFrom(data);
    },
    async remove(id, revision) {
      const { data, error } = await client.from("plan_courses").delete().eq("user_id", userId).eq("id", id).eq("revision", revision).select("id");
      if (error) refuse(error);
      if (!data?.length) throw changed();
    },
    async savePlan(plan, revision) {
      if (plan.targetCareer && !(await readTaxonomy(client)).careers.some(career => career.id === plan.targetCareer)) throw new AcademicError("INVALID_INPUT", "Choose a career from the list.", 400);
      const table = client.from("degree_plans");
      const { data, error } = revision
        ? await table.update(planRow(plan)).eq("user_id", userId).eq("revision", revision).select(planColumns).maybeSingle()
        : await table.insert({ ...planRow(plan), user_id: userId }).select(planColumns).maybeSingle();
      if (error?.code === "23505" || (!error && !data)) throw changed();
      if (error) refuse(error);
      return planFrom(data!);
    }
  };
}

/** Everything the page shows. The career's gaps come from Career analysis, so both pages always agree. */
export async function readPlanner(client: SupabaseClient, userId: string, profile: AccountProfile, snapshot: LearningSnapshot | null) {
  const store = academicStore(client, userId);
  const [plan, courses] = await Promise.all([store.plan(), store.courses()]);
  if (!plan) return null;
  const { ranked, detail } = await analyseCareers(client, userId, profile, snapshot, plan.targetCareer);
  return { plan, courses, progress: degreeProgress(courses, plan), career: { id: detail.id, title: detail.title, chosen: plan.targetCareer === detail.id }, careers: ranked.map(({ id, title }) => ({ id, title })), next: recommendCourses(courses, plan, detail.topics) };
}
export type Planner = NonNullable<Awaited<ReturnType<typeof readPlanner>>>;

export async function authorizeAcademic(): Promise<AcademicAccess | null> {
  const session = await signedInClient();
  if (!session) return null;
  const { client, userId } = session;
  return {
    ...academicStore(client, userId),
    async overview() {
      const [{ data, error }, snapshot] = await Promise.all([client.from("profiles").select("full_name,headline,location,bio,education_summary,project_summary,self_reported_skills").eq("id", userId).single(), readLearningSnapshot(client, userId).catch(() => null)]);
      if (error) throw new Error("Profile unavailable");
      const planner = await readPlanner(client, userId, profileFromRow(data), snapshot);
      return planner && { progress: planner.progress, career: planner.career, recommended: planner.next };
    }
  };
}
