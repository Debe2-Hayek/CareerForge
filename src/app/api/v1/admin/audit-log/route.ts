import { adminHandlers } from "@/lib/admin/handlers";
import { authorizeAdmin } from "@/lib/admin/server";

/** GET /api/v1/admin/audit-log?area=job&before=120: newest first. */
export const { readLog: GET } = adminHandlers(authorizeAdmin);
