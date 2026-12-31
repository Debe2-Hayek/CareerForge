"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { findPart } from "@/lib/help/find-part";
import { helpKey, helpParts, pageOfPart } from "@/lib/help/pages";
import { AppIcon } from "./app-icons";
import { canLeavePage } from "./unsaved-profile-guard";

// "Show me": goes to the page of a part and puts a bright ring around it. The page stays usable, so the student can press it at once.
const KEY = "careerforge-point", EVENT = "careerforge-point";
let target: string | null = null;
const remember = (id: string | null) => { target = id; try { if (id) sessionStorage.setItem(KEY, id); else sessionStorage.removeItem(KEY); } catch { /* memory is enough inside one visit */ } };
export function pointAt(id: string) { remember(id); window.dispatchEvent(new Event(EVENT)); }

/** How long a page may take to show the part. */
const PATIENCE = 6000;
type Place = { left: number; top: number; width: number; height: number };

export function PointAt({ onStart }: { onStart: () => void }) {
  const pathname = usePathname(), router = useRouter();
  const [id, setId] = useState<string | null>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const [missing, setMissing] = useState(false);
  const part = id ? helpParts.get(id) : undefined;

  useEffect(() => {
    const start = () => {
      let wanted = target;
      try { wanted ??= sessionStorage.getItem(KEY); } catch { /* no storage */ }
      const url = new URL(location.href), asked = url.searchParams.get("show");
      // A saved answer opened in a new tab carries the part in its address.
      if (asked && helpParts.has(asked)) { wanted = asked; url.searchParams.delete("show"); history.replaceState(history.state, "", url); }
      if (!wanted || !helpParts.has(wanted)) return;
      onStart();
      const page = pageOfPart(wanted)!;
      if (helpKey(pathname) !== helpParts.get(wanted)!.page && pathname !== page) { if (!canLeavePage()) { remember(null); return; } remember(wanted); router.push(page); return; }
      remember(null);
      setMissing(false); setPlace(null); setId(wanted);
    };
    const timer = setTimeout(start, 0);
    window.addEventListener(EVENT, start);
    return () => { clearTimeout(timer); window.removeEventListener(EVENT, start); };
  }, [pathname, router, onStart]);

  useEffect(() => {
    if (!id || !part) return;
    let element: HTMLElement | null = null, frame = 0;
    const began = performance.now();
    const measure = () => { if (!element?.isConnected) return; const box = element.getBoundingClientRect(); setPlace({ left: box.left - 6, top: box.top - 6, width: box.width + 12, height: box.height + 12 }); };
    const update = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure); };
    const watcher = new ResizeObserver(update);
    const end = () => { setId(null); setPlace(null); };
    const press = () => { if (element) end(); };
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); end(); } };
    const search = () => {
      if (element?.isConnected) return;
      const right = helpKey(location.pathname) === part.page;
      element = right ? findPart(part) : null;
      if (!element) { if (!right || performance.now() - began > PATIENCE) { setMissing(true); clearInterval(timer); } return; }
      setMissing(false);
      element.scrollIntoView({ block: element.offsetHeight > window.innerHeight * 0.7 ? "start" : "center", behavior: "instant" });
      // The ring starts under the fixed top bar otherwise.
      if (element.getBoundingClientRect().top < 84) window.scrollBy({ top: element.getBoundingClientRect().top - 96, behavior: "instant" });
      watcher.observe(document.body); watcher.observe(element);
      measure();
      const control = element.matches("a, button, summary") ? element : element.querySelector<HTMLElement>("a[href], button:not(:disabled), summary");
      control?.focus({ preventScroll: true });
    };
    search();
    const timer = setInterval(search, 150);
    window.addEventListener("resize", update); window.addEventListener("scroll", update, { passive: true, capture: true });
    document.addEventListener("pointerdown", press); document.addEventListener("keydown", key);
    return () => { clearInterval(timer); cancelAnimationFrame(frame); watcher.disconnect(); window.removeEventListener("resize", update); window.removeEventListener("scroll", update, { capture: true }); document.removeEventListener("pointerdown", press); document.removeEventListener("keydown", key); };
  }, [id, part]);

  if (!part) return null;
  if (missing) return <div className="guide-here is-note" role="status"><p>{helpKey(pathname) !== part.page ? `Open one first. Then ${part.name} is on its page.` : `I can't see "${part.name}" here right now.${part.when ? ` You see it ${part.when}.` : ""}`}</p>
    <button type="button" className="icon-button" aria-label="Close" onClick={() => { setMissing(false); setId(null); }}><AppIcon name="close" size={16} /></button></div>;
  if (!place) return null;
  const below = place.top + place.height + 12, left = Math.max(12, Math.min(place.left, window.innerWidth - 292));
  // Under the part; above it when there is no room; at the foot of the screen when the part fills it.
  const spot = below + 110 < window.innerHeight ? { left, top: below } : { left, bottom: Math.max(16, Math.min(window.innerHeight - place.top + 12, window.innerHeight - 200)) };
  return <>
    <div className="guide-ring" style={place} aria-hidden="true" />
    <div className="guide-here" role="status" style={spot}><p><b>{part.name}</b><small>{part.text}</small></p></div>
  </>;
}
