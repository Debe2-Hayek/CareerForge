import type { ContextChoice } from "./context";
import type { ChatMessage } from "./chat-store";
import { withoutCitations } from "./citations";
import { withProposals, type JobCard, type NextLink, type Proposal } from "./task-types";

/** One request to the assistant, the same from its page and from the robot. */
export type AskResult = { reply: string; kind: "help" | "page" | "choose" | "task" | "ai"; options?: { id: string; text: string }[]; proposals?: Proposal[]; jobs?: JobCard[]; links?: NextLink[]; cached: boolean; remaining: number | null; service: string | null; saved: boolean };
export type AskOptions = { page: string; direct?: "ai"; answerId?: string; chatId?: string };

export async function askAssistant(messages: readonly ChatMessage[], context: ContextChoice, { page, direct, answerId, chatId }: AskOptions): Promise<AskResult> {
  const shown = [...messages].reverse().find(message => message.jobs?.length)?.jobs?.map(job => job.id);
  let response: Response;
  try {
    response = await fetch("/api/v1/assistant", { method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(70000),
      body: JSON.stringify({ messages: messages.slice(-12).map(({ role, content, proposals }) => ({ role, content: role === "assistant" ? withProposals(withoutCitations(content), proposals).slice(0, 2000) || "…" : content })), context,
        ...(/^\/[a-z0-9/-]{0,119}$/i.test(page) ? { page } : {}), ...(direct ? { direct } : {}), ...(answerId ? { answerId } : {}), ...(chatId ? { chatId } : {}), ...(shown ? { shown } : {}) }) });
  } catch { throw new Error("The message did not go through. Check your connection and try again."); }
  const body = await response.json().catch(() => null);
  if (!response.ok || typeof body?.reply !== "string") throw new Error(body?.error?.message ?? "The assistant could not answer right now.");
  return body as AskResult;
}
/** The answer as a message, with what it offers. */
export const replyMessage = (result: AskResult): ChatMessage => ({ role: "assistant", content: result.reply, kind: result.kind, ...(result.service === "fake" ? { test: true } : {}),
  ...(result.options ? { options: result.options } : {}), ...(result.proposals ? { proposals: result.proposals } : {}), ...(result.jobs ? { jobs: result.jobs } : {}), ...(result.links ? { links: result.links } : {}) });
