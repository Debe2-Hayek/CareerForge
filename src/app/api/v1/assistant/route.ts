import { assistantHandlers } from "@/lib/assistant/handlers";
import { assistantProvider, readAssistantData } from "@/lib/assistant/server";
import { signedInClient } from "@/lib/cv-analysis/server";
import { authorizeAi } from "@/lib/ai/server";
import { chatStore } from "@/lib/assistant/chats";
import { taskTools } from "@/lib/assistant/task-tools";

export const maxDuration = 60;
export const { POST } = assistantHandlers(async () => {
  const session = await signedInClient();
  if (!session) return null;
  const ai = await authorizeAi();
  if (!ai) return null;
  return { userId: session.userId, tasks: taskTools(session.client, session.userId), runs: ai.runs, data: () => readAssistantData(session.client, session.userId), chats: chatStore(session.client) };
}, assistantProvider);
