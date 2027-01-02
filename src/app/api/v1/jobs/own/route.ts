import { ownJobHandlers } from "@/lib/jobs/own-handlers";
import { authorizeOwnJobs } from "@/lib/jobs/own-server";
export const { POST } = ownJobHandlers(authorizeOwnJobs);
