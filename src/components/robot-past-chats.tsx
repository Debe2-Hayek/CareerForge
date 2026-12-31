"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { groupChats } from "@/lib/assistant/chat-store";
import type { ChatDetail, ChatSummary } from "@/lib/assistant/chats";
import { AppIcon } from "./app-icons";

async function call(path = "", method = "GET") {
  const response = await fetch(`/api/v1/assistant/chats${path}`, { method, cache: "no-store", signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error("unavailable");
  return response.json();
}

/** The student's saved chats inside the robot: open one to go on with it, or delete it. The assistant's page shows the same list. */
export function RobotPastChats({ current, onOpen, onDeleted }: { current: string; onOpen: (chat: ChatDetail) => void; onDeleted: (id: string) => void }) {
  const [chats, setChats] = useState<ChatSummary[] | null>(null), [error, setError] = useState(""), [busy, setBusy] = useState(""), [asking, setAsking] = useState(""), [attempt, setAttempt] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let away = false;
    call().then(body => { if (!away) { setChats(body.chats); setError(""); } }).catch(() => { if (!away) setError("Your chats could not be loaded. Check your connection."); });
    return () => { away = true; };
  }, [attempt]);
  useEffect(() => { box.current?.focus({ preventScroll: true }); }, []);

  async function open(id: string) {
    setBusy(id); setError("");
    try { onOpen((await call(`/${id}`)).chat); } catch { setError("This chat could not be opened. Please try again."); setBusy(""); }
  }
  async function remove(id: string) {
    setBusy(id); setError("");
    try { await call(`/${id}`, "DELETE"); setChats(list => list?.filter(chat => chat.id !== id) ?? null); onDeleted(id); } catch { setError("The chat could not be deleted. Please try again."); }
    setBusy(""); setAsking(""); box.current?.focus({ preventScroll: true });
  }
  return <div ref={box} className="robot-log robot-past" tabIndex={-1} aria-label="Past chats" role="region" aria-busy={chats === null && !error}>
    {error && <p className="form-error" role="alert">{error} {chats === null && <button type="button" className="text-button" onClick={() => setAttempt(n => n + 1)}>Try again</button>}</p>}
    {chats === null && !error && <div className="chat-loading" role="status" aria-label="Loading your chats"><span /><span /><span /></div>}
    {chats?.length === 0 && <p>No saved chats yet. Everything you ask here is saved to your account, and only you can see it.</p>}
    {groupChats(chats ?? []).map(group => <section key={group.label}><h3>{group.label}</h3><ul>{group.chats.map(chat => <li key={chat.id} data-current={chat.id === current || undefined}>
      {asking === chat.id
        ? <div className="past-ask" role="group" aria-label={`Delete ${chat.title}?`}><span>Delete this chat?</span><button type="button" className="text-button is-danger" autoFocus disabled={!!busy} onClick={() => void remove(chat.id)}>Delete</button><button type="button" className="text-button" onClick={() => setAsking("")}>Keep</button></div>
        : <><button type="button" className="past-open" disabled={!!busy} aria-current={chat.id === current || undefined} onClick={() => void open(chat.id)}>{chat.title}</button>
          <button type="button" className="icon-button" aria-label={`Delete chat: ${chat.title}`} title="Delete" disabled={!!busy} onClick={() => setAsking(chat.id)}><AppIcon name="trash" size={16} /></button></>}
    </li>)}</ul></section>)}
    {!!chats?.length && <Link className="text-button" href="/career-assistant">Search and rename in the AI assistant</Link>}
  </div>;
}
