import { privateWriteLimit } from "@/lib/account/attempt-limit";
import { failure, isSameOrigin, json } from "@/lib/account/http";
import { readBoundedJson } from "@/lib/account/request-body";
import type { Channel } from "./channels";
import { channelSchema, datesSchema, leaveOutSchema, putBackSchema, type Step } from "./model";

export type InsightsAccess = {
  userId: string;
  /** False when the days are not in order, not in a sensible range, or not this person's. */
  setDates(jobId: string, dates: { id: number; on: string }[]): Promise<boolean>;
  /** False when this person never applied for the job. */
  setChannel(jobId: string, channel: Channel | null): Promise<boolean>;
  leaveOut(jobId: string): Promise<boolean>;
  /** After a removed job is saved again: its steps and their days return. `last` is used when the history does not know them. */
  putBack(jobId: string, last: Pick<Step, "stage"> & { on: string }): Promise<boolean>;
};

/** /api/v1/application-insights: POST puts back the steps of a job whose removal is undone, PUT corrects when things happened, PATCH says how it was sent, DELETE leaves a removed application out. */
export function insightsHandlers(authorize: () => Promise<InsightsAccess | null>) {
  async function open(request: Request) {
    if (!isSameOrigin(request)) return failure("FORBIDDEN", "This request must come from CareerForge.", 403);
    let access: InsightsAccess | null;
    try { access = await authorize(); } catch { return failure("AUTH_UNAVAILABLE", "Your session could not be verified. Please try again.", 503); }
    if (!access) return failure("UNAUTHORIZED", "Sign in to change your applications.", 401);
    return privateWriteLimit("tracker", access.userId) ? failure("RATE_LIMITED", "Too many requests. Wait a minute and try again.", 429) : access;
  }
  async function POST(request: Request) {
    const access = await open(request);
    if (access instanceof Response) return access;
    const input = putBackSchema.safeParse(await readBoundedJson(request, 1024));
    if (!input.success) return failure("INVALID_INPUT", "Choose an application.", 400);
    try { return await access.putBack(input.data.jobId, { stage: input.data.status, on: input.data.on }) ? json({ putBack: true }) : failure("CONFLICT", "Save this job first.", 409); }
    catch { return failure("INSIGHTS_UNAVAILABLE", "The steps could not be put back. Please try again.", 503); }
  }
  async function PUT(request: Request) {
    const access = await open(request);
    if (access instanceof Response) return access;
    const input = datesSchema.safeParse(await readBoundedJson(request, 4096));
    if (!input.success) return failure("INVALID_INPUT", "Choose a day for each step.", 400);
    try { return await access.setDates(input.data.jobId, input.data.dates) ? json({ saved: true }) : failure("INVALID_DATES", "Each step must be on or after the one before it, and not in the future.", 409); }
    catch { return failure("INSIGHTS_UNAVAILABLE", "The days could not be saved. Please try again.", 503); }
  }
  async function PATCH(request: Request) {
    const access = await open(request);
    if (access instanceof Response) return access;
    const input = channelSchema.safeParse(await readBoundedJson(request, 1024));
    if (!input.success) return failure("INVALID_INPUT", "Choose how you applied.", 400);
    try { return await access.setChannel(input.data.jobId, input.data.channel) ? json({ saved: true }) : failure("CONFLICT", "Mark this job as Applied first.", 409); }
    catch { return failure("INSIGHTS_UNAVAILABLE", "This could not be saved. Please try again.", 503); }
  }
  async function DELETE(request: Request) {
    const access = await open(request);
    if (access instanceof Response) return access;
    const input = leaveOutSchema.safeParse(await readBoundedJson(request, 1024));
    if (!input.success) return failure("INVALID_INPUT", "Choose an application.", 400);
    try { return await access.leaveOut(input.data.jobId) ? json({ leftOut: true }) : failure("CONFLICT", "This job is in My jobs. Set it back to Saved there instead.", 409); }
    catch { return failure("INSIGHTS_UNAVAILABLE", "This could not be changed. Please try again.", 503); }
  }
  return { POST, PUT, PATCH, DELETE };
}
