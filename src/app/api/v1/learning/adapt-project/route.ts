import { aiProvider, authorizeAi } from "@/lib/ai/server";
import { signedInClient } from "@/lib/cv-analysis/server";
import { adaptHandlers } from "@/lib/project-ideas/adapt-handlers";
import { adaptAccess } from "@/lib/project-ideas/adapt-server";

export const maxDuration = 60;
export const { POST, DELETE } = adaptHandlers(async () => {
  const session = await signedInClient();
  if (!session) return null;
  const ai = await authorizeAi();
  return ai && { runs: ai.runs, ...adaptAccess(session.client, session.userId) };
}, aiProvider);
