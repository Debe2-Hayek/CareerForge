"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { askAssistant, replyMessage } from "@/lib/assistant/ask";
import { helpAnswers } from "@/lib/help/answers";
import { helpKey, helpPages, helpParts } from "@/lib/help/pages";
import { AppIcon } from "./app-icons";
import { FoundJobs, Options, Reply, TaskCard, freshTask } from "./assistant-parts";
import { GuideRobot } from "./guide-robot";
import { changeRobotChat, newRobotChat, trimmed, useRobotChat, type RobotChat } from "./robot-chat-store";

const SHARE = "careerforge-robot-share";
const readShare = () => { try { return localStorage.getItem(SHARE) !== "off"; } catch { return true; } };
/** Up to three questions this page often raises. */
const questionsFor = (path: string) => { const key = helpKey(path); return helpAnswers.filter(answer => answer.show && helpParts.get(answer.show)?.page === key).slice(0, 3); };
/** The list of jobs is drawn as cards, so its lines are left out of the text. */
const withoutJobLines = (text: string) => text.split("\n").filter(line => !/^\d\. .+\(.+\)/.test(line)).join("\n");

/** The robot's chat: explains the open page, points at things, answers questions and prepares small tasks. */
export function RobotChatPanel({ id, still, onClose, children }: { id: string; still: boolean; onClose: () => void; /** Shown while the chat is empty: tour, page help, hide. */ children: (ask: (text: string) => void) => ReactNode }) {
  const pathname = usePathname(), chat = useRobotChat(), key = helpKey(pathname);
  const [draft, setDraft] = useState(""), [error, setError] = useState(""), [left, setLeft] = useState<number | null>(null);
  const [share, setShare] = useState(readShare);
  const log = useRef<HTMLDivElement>(null), input = useRef<HTMLTextAreaElement>(null);
  const { messages, busy } = chat;

  useEffect(() => { const box = log.current; if (!box || !messages.length) return; const last = box.querySelector<HTMLElement>(".robot-turn:last-of-type"); box.scrollTo({ top: last && messages.at(-1)?.role === "assistant" ? last.offsetTop - 12 : box.scrollHeight, behavior: still ? "instant" : "smooth" }); }, [messages, busy, still]);
  useEffect(() => { const box = input.current; if (!box) return; box.style.height = "auto"; box.style.height = `${Math.min(box.scrollHeight, 120)}px`; }, [draft]);
  useEffect(() => { if (window.matchMedia("(pointer: fine)").matches) input.current?.focus({ preventScroll: true }); }, []);

  async function send(text: string, extra: { direct?: "ai"; answerId?: string } = {}, repeat = false) {
    const content = text.trim();
    if (!content || busy) return;
    setError(""); setDraft("");
    const before = messages, next = repeat ? before.slice(0, -1) : [...before, { role: "user" as const, content }];
    const chatId = chat.chatId || crypto.randomUUID();
    changeRobotChat(now => ({ ...now, chatId, messages: next, busy: true }));
    try {
      const result = await askAssistant(next, { profile: share, history: share, careers: share, jobs: share }, { page: pathname, chatId, ...extra });
      // A new chat started meanwhile keeps its own messages.
      changeRobotChat(now => now.chatId === chatId ? trimmed({ ...now, messages: [...next, replyMessage(result)], tasks: result.proposals ? { ...now.tasks, [next.length]: freshTask(result.proposals) } : now.tasks }) : now);
      if (result.remaining !== null) setLeft(result.remaining);
    } catch (problem) { changeRobotChat(now => now.chatId === chatId ? { ...now, messages: before } : now); setError(problem instanceof Error ? problem.message : "Please try again."); if (!repeat) setDraft(content); }
    finally { changeRobotChat(now => ({ ...now, busy: false })); if (window.matchMedia("(pointer: fine)").matches) input.current?.focus({ preventScroll: true }); }
  }
  const change = (patch: (now: RobotChat) => RobotChat) => changeRobotChat(patch);
  const shareNow = (on: boolean) => { setShare(on); try { localStorage.setItem(SHARE, on ? "on" : "off"); } catch { /* this visit only */ } };

  return <>
    <header className="robot-bar"><GuideRobot still={still} /><div><h2 id={id}>Guide</h2><p>{key ? `You are on ${helpPages[key].name}` : "Ask me anything"}</p></div>
      {messages.length > 0 && <button type="button" className="icon-button" aria-label="Start a new chat" title="New chat" onClick={() => { newRobotChat(); setError(""); }}><AppIcon name="compose" size={18} /></button>}
      <button type="button" className="icon-button" aria-label="Close the guide" title="Close" onClick={onClose}><AppIcon name="close" size={18} /></button></header>
    <div ref={log} className="robot-log" role="log" aria-live="polite" aria-busy={busy} tabIndex={0} aria-label="Conversation">
      {!messages.length && <div className="robot-hello"><p>Hi! Ask me how anything works, or tell me what to do, for example &ldquo;add Python to my skills&rdquo;.</p>
        {children(text => void send(text))}
        {questionsFor(pathname).length > 0 && <div className="answer-options" role="group" aria-label="Often asked on this page">{questionsFor(pathname).map(answer => <button key={answer.id} type="button" disabled={busy} onClick={() => void send(answer.ask[0], { answerId: answer.id })}>{answer.ask[0]}</button>)}</div>}</div>}
      {messages.map((message, i) => <div key={i} className={`robot-turn from-${message.role}`}>
        <span className="sr-only">{message.role === "user" ? "You said:" : "Guide:"}</span>
        {message.test && <em className="assistant-test">test AI, not real</em>}
        {message.role === "user" ? <p>{message.content}</p> : <Reply text={message.jobs ? withoutJobLines(message.content) : message.content} />}
        {message.jobs && <FoundJobs jobs={message.jobs} saved={chat.saved} onSaved={(job, state) => change(now => { const saved = { ...now.saved }; if (state) saved[job] = state; else delete saved[job]; return { ...now, saved }; })} />}
        {message.proposals && <TaskCard proposals={message.proposals} state={chat.tasks[i] ?? freshTask(message.proposals)} onState={state => change(now => ({ ...now, tasks: { ...now.tasks, [i]: state } }))} />}
        {message.options && i === messages.length - 1 && <Options options={message.options} disabled={busy} onPick={option => void send(option.text, { answerId: option.id })} onAi={() => void send(messages[i - 1].content, { direct: "ai" }, true)} />}
        {message.kind === "help" && i === messages.length - 1 && messages[i - 1] && <button type="button" className="text-button robot-more" disabled={busy} onClick={() => void send(messages[i - 1].content, { direct: "ai" })}>Not what you meant? Ask the AI</button>}
      </div>)}
      {busy && <div className="robot-turn from-assistant chat-dots" aria-label="The guide is writing"><span /><span /><span /></div>}
    </div>
    <footer className="robot-foot">
      {error && <p className="form-error" role="alert">{error}</p>}
      <form onSubmit={(event: FormEvent) => { event.preventDefault(); void send(draft); }}>
        <label className="sr-only" htmlFor={`${id}m`}>Your message</label>
        <textarea ref={input} id={`${id}m`} rows={1} maxLength={2000} value={draft} placeholder="Ask or tell me what to do…" onChange={event => setDraft(event.target.value)} onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send(draft); } }} />
        <button type="submit" className="chat-send" disabled={busy || !draft.trim()} aria-label="Send"><AppIcon name="up" /></button>
      </form>
      <details><summary>What is sent?{left !== null && <span>{left} AI answers left today</span>}</summary>
        <p>Answers about the site come from fixed texts and are not sent to an AI. For other questions the AI service gets the messages of this chat, the name of the page{share ? ", and your profile, history, career matches and saved jobs" : ""}. Never your password, files or email. Chats are saved to your account in the <Link href="/career-assistant">AI assistant</Link>, where you can delete them.</p>
        <label><input type="checkbox" checked={share} onChange={event => shareNow(event.target.checked)} />Use my profile in AI answers</label></details>
    </footer>
  </>;
}
