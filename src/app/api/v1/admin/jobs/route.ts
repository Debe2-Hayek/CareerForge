import { adminHandlers } from "@/lib/admin/handlers";
import { authorizeAdmin } from "@/lib/admin/server";

/** POST /api/v1/admin/jobs: an admin adds a job. */
export const { createJob: POST } = adminHandlers(authorizeAdmin);
