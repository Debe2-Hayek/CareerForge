import { z } from "zod";
import { failure, isSameOrigin, json } from "../account/http";
import { readBoundedJson } from "../account/request-body";
import { AiError, type AiProviderInfo } from "../ai/provider";
import { AiLimitError, runAiText, type AiRunStore } from "../ai/runner";
import { ASSISTANT_PROMPT, contextBlock, systemPrompt, type AssistantData } from "./context";
import { titleFor } from "./chat-store";
import { addCitations, withoutCitations } from "./citations";
import { findPassages, type Passage } from "./knowledge";
import type { ChatStore } from "./chats";
import { createAttemptLimit } from "../account/attempt-limit";
import { helpAnswers } from "../help/answers";
import { findHelp } from "../help/match";
import { answerText, asksAboutPage, helpPassages, pageForAi, pageText } from "../help/reply";
import { asTaskLines, asksToWrite } from "./fields";
import { REWRITE, saysTheSame } from "./review";
import { MAX_PROPOSALS, withProposals } from "./task-types";
import { guidedTask, readTasks, runTasks, shownSchema, tasksFromAi, type TaskReply, type TaskTools } from "./tasks";

const turn = z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(2000) }).strict();
export const assistantRequestSchema = z.object({
  messages: z.array(turn).min(1).max(12).refine(list => list.length > 0 && list[list.length - 1].role === "user", { message: "The last message must be the user's." }),
  context: z.object({ profile: z.boolean(), history: z.boolean(), careers: z.boolean(), jobs: z.boolean().optional() }).strict(),
  chatId: z.string().uuid().optional(),
  /** The page the person has open. Its help text is used; nothing else of the page is read. */
  page: z.string().max(120).regex(/^\/[a-z0-9/-]*$/i).optional(),
  /** "ai": skip the fixed answers, because the person asked for the AI. */
  direct: z.literal("ai").optional(),
  /** The fixed answer the person chose from "Do you mean…". */
  answerId: z.string().max(40).optional(),
  /** The jobs the assistant listed last, for "save the second one". */
  shown: shownSchema.optional()
}).strict();
export type ReplyKind = "help" | "page" | "choose" | "task" | "ai";
export type AssistantAccess = { data(): Promise<AssistantData>; runs: AiRunStore; chats?: ChatStore; tasks?: TaskTools; userId?: string };
export const serviceLabel: Record<AiProviderInfo["service"], string> = { openai: "OpenAI", openrouter: "a DeepSeek model through OpenRouter", deepseek: "DeepSeek", fake: "the development test AI" };

/** Passages for the latest question. A follow-up such as "why is that?" finds nothing alone, so the question before it is added. */
export function passagesFor(messages: readonly { role: string; content: string }[], search: (question: string) => Passage[] = findPassages): Passage[] {
  const [question, before] = messages.filter(message => message.role === "user").map(message => message.content).reverse();
  const found = search(question);
  return found.length || !before ? found : search(`${before} ${question}`);
}

const saidBy = (messages: readonly { role: string; content: string }[]) => messages.filter(message => message.role === "user").map(message => message.content).join("\n");

/** POST /api/v1/assistant: one reply, using CareerForge's content and only the context the user chose to share. */
export function assistantHandlers(authorize: () => Promise<AssistantAccess | null>, provider: () => AiProviderInfo | null) {
  // Fixed answers and tasks cost nothing, so the daily limit does not count them; this only stops a program from flooding the site.
  const free = createAttemptLimit();
  async function save(access: AssistantAccess, chatId: string | undefined, messages: { role: "user" | "assistant"; content: string }[], reply: string, test: boolean) {
    // The question and its answer are saved to the person's chat on the server, so the answer is kept
    // even if the page closed while it was being written. A failed save never loses the answer itself.
    if (!chatId || !access.chats) return false;
    try { await access.chats.append(chatId, titleFor(messages), [messages[messages.length - 1], { role: "assistant", content: reply, ...(test ? { test: true as const } : {}) }]); return true; } catch { return false; }
  }
  /** An answer without AI: the open page, a chosen or clear fixed answer, or a task. Null when only the AI can answer. */
  async function withoutAi(access: AssistantAccess, input: z.infer<typeof assistantRequestSchema>, question: string): Promise<(TaskReply & { kind: ReplyKind; options?: { id: string; text: string }[] }) | null> {
    if (input.direct === "ai" || input.page === undefined) return null;
    const path = input.page, chosen = helpAnswers.find(answer => answer.id === input.answerId);
    if (chosen) return { kind: "help", reply: answerText(chosen) };
    const place = { path, shown: input.shown ?? [], said: saidBy(input.messages) };
    const guide = access.tasks ? guidedTask(question, input.messages.at(-2)?.content) : null;
    if (guide === "stop") return { kind: "task", reply: "All right, we stop here. Say \"fill my profile with me\" to go on another time." };
    if (guide) return { kind: "task", ...await runTasks([guide], access.tasks!, place) };
    const page = asksAboutPage(question) ? pageText(path) : null;
    if (page) return { kind: "page", reply: page };
    const tasks = access.tasks ? readTasks(question) : null;
    if (tasks) { const done = await runTasks(tasks, access.tasks!, place); if (done.reply) return { kind: "task", ...done }; }
    if (access.tasks && asksToWrite(question)) return null; // "Write a better headline" is a wish, not a question about the page.
    const help = findHelp(question, path);
    if (help.kind === "answer") return { kind: "help", reply: answerText(help.answer) };
    if (help.kind === "choose") return { kind: "choose", reply: help.answers.length > 1 ? "Which of these do you mean?" : "Do you mean this?", options: help.answers.map(answer => ({ id: answer.id, text: answer.ask[0] })) };
    return null;
  }
  /** Better profile texts as cards. Only the texts are taken from the AI, never its advice; without them the list of what helps still stands. */
  async function rewrite(access: AssistantAccess, input: z.infer<typeof assistantRequestSchema>, info: AiProviderInfo | null): Promise<{ note: string; proposals?: TaskReply["proposals"]; remaining: number | null }> {
    if (!input.context.profile) return { note: "I can also write a better headline and about me text if you let me use your profile in AI answers.", remaining: null };
    if (!info) return { note: "", remaining: null };
    try {
      const system = systemPrompt(contextBlock(await access.data(), { ...input.context, jobs: false }), [], { canAct: true });
      const run = await runAiText(access.runs, info.provider, { feature: "assistant_chat", promptVersion: ASSISTANT_PROMPT, request: { system, user: REWRITE, history: [], maxTokens: 500 }, cacheKey: [system, REWRITE] });
      const texts = tasksFromAi(run.text, REWRITE).tasks.filter(task => task.do === "set_field" && (task.field === "headline" || task.field === "bio"));
      // A text that failed the check is simply not offered.
      const written = (await runTasks(texts, access.tasks!, { path: input.page!, shown: [], said: saidBy(input.messages) })).proposals?.filter(item => item.do !== "set_field" || !saysTheSame(item.before, item.value));
      const proposals = written?.length ? written : undefined;
      return { note: proposals ? `I also wrote ${proposals.length > 1 ? "new texts" : "a new text"} from your own facts. Read ${proposals.length > 1 ? "them" : "it"} first: you can edit or leave out anything.` : "Your texts can stay as they are: I found no better words that are also true.", proposals, remaining: run.remaining };
    } catch (error) {
      return { note: error instanceof AiLimitError ? `I did not write new texts this time. ${error.message}` : "I could not write new texts just now. Say \"write a better headline\" in a moment.", remaining: null };
    }
  }
  async function POST(request: Request) {
    if (!isSameOrigin(request)) return failure("FORBIDDEN", "This request must come from CareerForge.", 403);
    let access: AssistantAccess | null;
    try { access = await authorize(); }
    catch { return failure("AUTH_UNAVAILABLE", "Your session could not be verified. Please try again.", 503); }
    if (!access) return failure("UNAUTHORIZED", "Sign in to use the assistant.", 401);
    const input = assistantRequestSchema.safeParse(await readBoundedJson(request, 40000));
    if (!input.success) return failure("INVALID_INPUT", "Write a message of up to 2,000 characters. Conversations keep the last 12 messages.", 400);
    const info = provider(), question = input.data.messages[input.data.messages.length - 1].content;
    if (input.data.page !== undefined && free("assistant", access.userId ?? "", 40, 60000)) return failure("RATE_LIMITED", "That was a lot of messages. Please wait a minute.", 429);
    const found = await withoutAi(access, input.data, question);
    if (found) {
      const { rewrite: wanted, ...first } = found, extra = wanted ? await rewrite(access, input.data, info) : null;
      const ready = extra ? { ...first, reply: [first.reply, extra.note].filter(Boolean).join("\n\n"), ...(first.proposals || extra.proposals ? { proposals: [...first.proposals ?? [], ...extra.proposals ?? []].slice(0, MAX_PROPOSALS) } : {}) } : first;
      const text = ready.options ? `${ready.reply}\n${ready.options.map(option => `- ${option.text}`).join("\n")}` : ready.reply;
      return json({ ...ready, cached: false, remaining: extra?.remaining ?? null, service: extra?.proposals ? info!.service : null, saved: await save(access, input.data.chatId, input.data.messages, withProposals(text, ready.proposals), !!extra?.proposals && info!.service === "fake") });
    }
    if (!info) return failure("AI_NOT_CONFIGURED", "The assistant is not available right now.", 501);
    try {
      // Context is read on the server from the user's own records, never taken from the browser.
      const context = contextBlock(await access.data(), input.data.context);
      const messages = input.data.messages.map(message => message.role === "assistant" ? { ...message, content: asTaskLines(withoutCitations(message.content)) || "…" } : message);
      let passages: Passage[] = [];
      try { passages = passagesFor(messages); } catch { /* the assistant still answers without sources */ }
      const place = input.data.page, canAct = place !== undefined && !!access.tasks;
      if (place !== undefined) {
        // A site text that fits comes first. Loosely related ones come after the learning content, so they never push out a better source.
        const help = findHelp(question, place);
        passages = help.kind === "none" ? [...passages, ...helpPassages(help.related)] : [...helpPassages(help.kind === "answer" ? [help.answer] : help.answers), ...passages];
      }
      const system = systemPrompt(context, passages, { here: place === undefined ? null : pageForAi(place), canAct });
      const run = await runAiText(access.runs, info.provider, {
        feature: "assistant_chat", promptVersion: ASSISTANT_PROMPT,
        request: { system, user: messages[messages.length - 1].content, history: messages.slice(-11, -1), maxTokens: 700 },
        cacheKey: [system, JSON.stringify(messages)]
      });
      // A task the AI names is checked like one the person typed; the text itself can never change anything.
      const { text, tasks } = canAct ? tasksFromAi(run.text, question, messages.filter(message => message.role === "user").slice(-3, -1).map(message => message.content).join(" ")) : { text: run.text, tasks: [] };
      const done = tasks.length ? await runTasks(tasks, access.tasks!, { path: place!, shown: input.data.shown ?? [], said: saidBy(messages) }) : null;
      // "My page looks sad, help": the AI understood the wish. The list and the texts answer it, so its own words are left out.
      const review = tasks.some(task => task.do === "review_profile"), extra = done?.rewrite && !done.proposals ? await rewrite(access, input.data, info) : null;
      if (done && extra?.proposals) done.proposals = extra.proposals;
      const reply = [review ? "" : addCitations(text, passages), done?.reply, extra?.note].filter(Boolean).join("\n\n");
      const saved = await save(access, input.data.chatId, messages, withProposals(reply, done?.proposals), info.service === "fake");
      return json({ kind: "ai" satisfies ReplyKind, reply, ...(done?.proposals ? { proposals: done.proposals } : {}), ...(done?.jobs ? { jobs: done.jobs } : {}), ...(done?.links ? { links: done.links } : {}), cached: run.cached, remaining: extra?.remaining ?? run.remaining, service: info.service, saved });
    } catch (error) {
      if (error instanceof AiLimitError) {
        const response = failure(error.code, error.message, 429);
        if (error.retryAfter) response.headers.set("Retry-After", String(error.retryAfter));
        return response;
      }
      if (error instanceof AiError) return error.code === "AI_TIMEOUT" ? failure("AI_TIMEOUT", "The assistant took too long. Please try again.", 504) : failure("AI_UNAVAILABLE", "The assistant could not answer right now. Please try again later.", 503);
      return failure("ASSISTANT_UNAVAILABLE", "The assistant could not answer right now. Please try again.", 503);
    }
  }
  return { POST };
}
