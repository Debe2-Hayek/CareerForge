import { ownJobHandlers } from "@/lib/jobs/own-handlers";
import { authorizeOwnJobs } from "@/lib/jobs/own-server";
const handlers = ownJobHandlers(authorizeOwnJobs);
export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) { return handlers.PUT(request, (await context.params).id); }
