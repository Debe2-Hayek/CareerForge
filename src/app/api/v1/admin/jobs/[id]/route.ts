import { adminHandlers } from "@/lib/admin/handlers";
import { authorizeAdmin } from "@/lib/admin/server";

type Place = { params: Promise<{ id: string }> };
const admin = adminHandlers(authorizeAdmin);
/** PUT edits a job of our own, PATCH hides or shows any job, DELETE removes one that nobody uses. */
export const PUT = async (request: Request, { params }: Place) => admin.updateJob(request, (await params).id);
export const PATCH = async (request: Request, { params }: Place) => admin.hideJob(request, (await params).id);
export const DELETE = async (request: Request, { params }: Place) => admin.deleteJob(request, (await params).id);
