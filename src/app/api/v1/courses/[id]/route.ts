import { academicHandlers } from "@/lib/academic/handlers";
import { authorizeAcademic } from "@/lib/academic/server";

const handlers = academicHandlers(authorizeAcademic);
type Context = { params: Promise<{ id: string }> };
export async function PATCH(request: Request, context: Context) { return handlers.update(request, (await context.params).id); }
export async function DELETE(request: Request, context: Context) { return handlers.remove(request, (await context.params).id); }
