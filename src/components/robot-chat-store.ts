"use client";

import { useSyncExternalStore } from "react";
import type { ChatMessage } from "@/lib/assistant/chat-store";
import type { TaskState } from "./assistant-parts";

/**
 * The robot's conversation. Every page draws its own frame, so the talk has to outlive the component: it is kept for this
 * browser tab, and removed when somebody signs in or out. The words are also saved to the account like every other chat.
 */
export type RobotChat = { open: boolean; /** An answer is on its way, also while the student changes page. */ busy: boolean; chatId: string; messages: ChatMessage[]; tasks: Record<number, TaskState>; saved: Record<string, "saved" | "busy"> };
const KEY = "careerforge-robot-chat", EVENT = "careerforge-robot-chat", KEPT = 40;
const empty: RobotChat = { open: false, busy: false, chatId: "", messages: [], tasks: {}, saved: {} };
let current: RobotChat | null = null;

function load(): RobotChat {
  if (current) return current;
  try { const found = JSON.parse(sessionStorage.getItem(KEY) ?? "null"); if (found && Array.isArray(found.messages) && typeof found.chatId === "string") return current = { ...empty, ...found, busy: false }; } catch { /* start fresh */ }
  return current = empty;
}
export function changeRobotChat(change: (chat: RobotChat) => RobotChat) {
  current = change(load());
  try { sessionStorage.setItem(KEY, JSON.stringify(current)); } catch { /* memory is enough for this page */ }
  window.dispatchEvent(new Event(EVENT));
}
export function forgetRobotChat() { current = null; try { sessionStorage.removeItem(KEY); sessionStorage.removeItem("careerforge-point"); } catch { /* no storage */ } window.dispatchEvent(new Event(EVENT)); }
export const newRobotChat = () => changeRobotChat(chat => ({ ...empty, open: chat.open }));
/** Room for one more question; the oldest messages stay only in the saved chat. */
export const trimmed = (chat: RobotChat): RobotChat => { const cut = Math.max(0, chat.messages.length - KEPT); return cut ? { ...chat, messages: chat.messages.slice(cut), tasks: Object.fromEntries(Object.entries(chat.tasks).flatMap(([i, task]) => Number(i) >= cut ? [[Number(i) - cut, task]] : [])) } : chat; };
const subscribe = (callback: () => void) => { window.addEventListener(EVENT, callback); return () => window.removeEventListener(EVENT, callback); };
export const useRobotChat = () => useSyncExternalStore(subscribe, load, () => empty);
