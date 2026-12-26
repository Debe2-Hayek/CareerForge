import { aiProvider, authorizeAi } from "@/lib/ai/server";
import { agentHandlers } from "@/lib/application-agent/handlers";
import { agentAccess } from "@/lib/application-agent/server";
import { signedInClient } from "@/lib/cv-analysis/server";

export const maxDuration = 300;
export const { POST, PATCH, DELETE } = agentHandlers(async () => {
  const session = await signedInClient();
  if (!session) return null;
  const ai = await authorizeAi();
  return ai && { runs: ai.runs, ...agentAccess(session.client, session.userId) };
}, aiProvider);
