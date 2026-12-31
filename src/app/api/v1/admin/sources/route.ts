import { adminHandlers } from "@/lib/admin/handlers";
import { authorizeAdmin } from "@/lib/admin/server";

/** Where jobs come from, and how applications to them work. */
export const { readSources: GET, saveSource: PUT } = adminHandlers(authorizeAdmin);
