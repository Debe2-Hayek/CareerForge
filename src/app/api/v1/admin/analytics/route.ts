import { adminHandlers } from "@/lib/admin/handlers";
import { authorizeAdmin } from "@/lib/admin/server";

/** GET /api/v1/admin/analytics: counts only. */
export const { readStatistics: GET } = adminHandlers(authorizeAdmin);
