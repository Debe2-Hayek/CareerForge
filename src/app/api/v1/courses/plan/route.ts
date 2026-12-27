import { academicHandlers } from "@/lib/academic/handlers";
import { authorizeAcademic } from "@/lib/academic/server";

const handlers = academicHandlers(authorizeAcademic);
export const GET = handlers.overview;
export const PUT = handlers.savePlan;
