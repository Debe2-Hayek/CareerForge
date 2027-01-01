"use client";

import { useEffect } from "react";
import type { AccountProfile } from "@/lib/account/schemas";
import type { TopicState } from "@/lib/learning/schema";

const leaveEvent = "careerforge:leave";

/** Asks every open form whether the page can be left. Call it before an action that cannot be undone, such as signing out. */
export function canLeavePage() { return window.dispatchEvent(new Event(leaveEvent, { cancelable: true })); }

/** A change saved from the robot's chat, so the open page can show it at once instead of old data. */
export type SavedChange = { kind: "profile"; profile: AccountProfile } | { kind: "jobs" } | { kind: "history" } | { kind: "learning"; courseId: string; itemId?: string; state?: TopicState | null };
const changeEvent = "careerforge:change", profileEvent = "careerforge:profile-change";
export function announceChange(change: SavedChange) { window.dispatchEvent(new CustomEvent(changeEvent, { detail: change })); }
export function onSavedChange(show: (change: SavedChange) => void) {
  const listen = (event: Event) => show((event as CustomEvent<SavedChange>).detail);
  window.addEventListener(changeEvent, listen);
  return () => window.removeEventListener(changeEvent, listen);
}
/** False while the profile form holds edits that a change from outside would overwrite. */
export const canChangeProfile = () => window.dispatchEvent(new Event(profileEvent, { cancelable: true }));

/** Runs `ask` when something is about to leave the page through `canLeavePage`; returning false stops it. */
export function onLeavePage(ask: () => boolean) {
  const listen = (event: Event) => { if (!event.defaultPrevented && !ask()) event.preventDefault(); };
  window.addEventListener(leaveEvent, listen);
  return () => window.removeEventListener(leaveEvent, listen);
}

export function useUnsavedProfileGuard(dirty: boolean, message = "Leave without saving your profile changes?") {
  useEffect(() => {
    if (!dirty) return;
    // Once the person has said yes, the browser must not ask the same question again.
    let agreed = false;
    const unload = (event: BeforeUnloadEvent) => { if (agreed) return; event.preventDefault(); event.returnValue = ""; };
    const navigate = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
      const url = new URL(link.href, location.href);
      if (url.origin === location.origin && url.pathname === location.pathname && url.search === location.search) return;
      if (!window.confirm(message)) { event.preventDefault(); event.stopPropagation(); }
    };
    const keep = (event: Event) => event.preventDefault();
    window.addEventListener(profileEvent, keep);
    const stopAsking = onLeavePage(() => (agreed = window.confirm(message)));
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", navigate, true);
    return () => { stopAsking(); window.removeEventListener(profileEvent, keep); window.removeEventListener("beforeunload", unload); document.removeEventListener("click", navigate, true); };
  }, [dirty, message]);
}
