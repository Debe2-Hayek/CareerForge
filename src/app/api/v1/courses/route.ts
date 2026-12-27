import { academicHandlers } from "@/lib/academic/handlers";
import { authorizeAcademic } from "@/lib/academic/server";

const handlers = academicHandlers(authorizeAcademic);
export const GET = handlers.list;
export const POST = handlers.add;
