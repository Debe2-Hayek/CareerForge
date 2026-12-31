import { authorizeAdmin } from "@/lib/admin/server";
import { taxonomyHandlers } from "@/lib/admin/taxonomy-handlers";

const handlers = taxonomyHandlers(authorizeAdmin);
type Context = { params: Promise<{ kind: string }> };
export const PUT = async (request: Request, { params }: Context) => handlers.PUT(request, (await params).kind);
export const DELETE = async (request: Request, { params }: Context) => handlers.DELETE(request, (await params).kind);
export const POST = async (request: Request, { params }: Context) => handlers.POST(request, (await params).kind);
