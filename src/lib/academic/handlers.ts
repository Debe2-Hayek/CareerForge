import { z } from "zod";
import { privateWriteLimit } from "@/lib/account/attempt-limit";
import { failure, isSameOrigin, json } from "@/lib/account/http";
import { readBoundedJson } from "@/lib/account/request-body";
import { courseSchema, planSchema, type Course, type CourseFields, type DegreePlan } from "./model";

export class AcademicError extends Error {
  constructor(public code: string, message: string, public status: number) { super(message); }
}
export type AcademicAccess = {
  userId: string;
  courses(): Promise<Course[]>;
  add(courses: CourseFields[]): Promise<Course[]>;
  update(id: string, revision: string, course: CourseFields): Promise<Course>;
  remove(id: string, revision: string): Promise<void>;
  plan(): Promise<(DegreePlan & { revision: string }) | null>;
  /** `revision` is null when the plan is new. */
  savePlan(plan: DegreePlan, revision: string | null): Promise<DegreePlan & { revision: string }>;
  /** Progress and the recommended courses (report: GET /api/v1/courses/plan). Null before a plan exists. */
  overview(): Promise<unknown | null>;
};

const addSchema = z.object({ courses: z.array(courseSchema).min(1).max(100) }).strict();
const updateSchema = z.object({ revision: z.uuid(), course: courseSchema }).strict();
const removeSchema = z.object({ revision: z.uuid() }).strict();
const savePlanSchema = z.object({ plan: planSchema, revision: z.uuid().nullable() }).strict();

/** /api/v1/courses, /api/v1/courses/[id] and /api/v1/courses/plan: the owner's own courses and degree plan. */
export function academicHandlers(authorize: () => Promise<AcademicAccess | null>) {
  async function run(request: Request, action: (access: AcademicAccess) => Promise<Response>) {
    const writes = request.method !== "GET";
    if (writes && !isSameOrigin(request)) return failure("FORBIDDEN", "This request must come from CareerForge.", 403);
    let access: AcademicAccess | null;
    try { access = await authorize(); } catch { return failure("AUTH_UNAVAILABLE", "Your session could not be verified. Please try again.", 503); }
    if (!access) return failure("UNAUTHORIZED", "Sign in to use the Academic planner.", 401);
    const wait = writes && privateWriteLimit("learning", access.userId);
    if (wait) { const response = failure("RATE_LIMITED", "Too many requests. Wait a minute and try again.", 429); response.headers.set("Retry-After", String(wait)); return response; }
    try { return await action(access); }
    catch (error) { return error instanceof AcademicError ? failure(error.code, error.message, error.status) : failure("PLANNER_UNAVAILABLE", "Your planner could not be reached. Please try again.", 503); }
  }
  /** Reads the body, or answers with the first clear reason why it was refused. */
  async function read<T>(request: Request, schema: z.ZodType<T>, max: number, fallback: string): Promise<T | Response> {
    const input = schema.safeParse(await readBoundedJson(request, max));
    if (input.success) return input.data;
    return failure("INVALID_INPUT", input.error.issues.find(issue => issue.code === "custom" && issue.message !== "Invalid input")?.message ?? fallback, 400);
  }
  const checkCourse = "Check the course: it needs a name, credits from 0 to 60, and a grade like 85 or B+.";
  const withId = (id: string, action: () => Promise<Response>) => z.uuid().safeParse(id).success ? action() : Promise.resolve(failure("NOT_FOUND", "This course is not in your plan.", 404));
  return {
    list: (request: Request) => run(request, async access => json({ courses: await access.courses() })),
    add: (request: Request) => run(request, async access => { const input = await read(request, addSchema, 131072, checkCourse); return input instanceof Response ? input : json({ courses: await access.add(input.courses) }, 201); }),
    update: (request: Request, id: string) => run(request, access => withId(id, async () => { const input = await read(request, updateSchema, 8192, checkCourse); return input instanceof Response ? input : json({ course: await access.update(id, input.revision, input.course) }); })),
    remove: (request: Request, id: string) => run(request, access => withId(id, async () => { const input = await read(request, removeSchema, 512, "Choose a course."); if (input instanceof Response) return input; await access.remove(id, input.revision); return new Response(null, { status: 204 }); })),
    overview: (request: Request) => run(request, async access => json({ plan: await access.overview() })),
    savePlan: (request: Request) => run(request, async access => { const input = await read(request, savePlanSchema, 4096, "Check your degree: a name, the credits it needs (up to 600) and the pass mark."); return input instanceof Response ? input : json({ plan: await access.savePlan(input.plan, input.revision) }); })
  };
}
