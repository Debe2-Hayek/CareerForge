"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { LAST_STEP, intro, outro, placeCard, scrollNeeded, stops, type Box } from "@/lib/guide";
import { AppIcon } from "./app-icons";
import { GuideRobot } from "./guide-robot";
import { PointAt } from "./guide-point";
import { RobotChatPanel } from "./robot-chat";
import { changeRobotChat, useRobotChat } from "./robot-chat-store";
import { canLeavePage } from "./unsaved-profile-guard";
import { helpKey } from "@/lib/help/pages";

// What this browser remembers: whether the tour was offered (localStorage), and for this visit only (this tab) whether the
// robot is hidden and the step of a running tour. A hidden robot is back at the next visit: nobody loses it for good. Every page draws its own frame, so the tour's place has to outlive the component.
const SEEN = "careerforge-guide", HIDDEN = "careerforge-guide-hidden", STEP = "careerforge-guide-step", CHANGED = "careerforge-guide", OPEN = "careerforge-guide-open", MOTION = "careerforge-motion";
const memory = new Map<string, string>();
const area = (key: string) => key === STEP || key === HIDDEN ? sessionStorage : localStorage;
function read(key: string): string | null { try { return area(key).getItem(key); } catch { return memory.get(key) ?? null; } }
function write(key: string, value: string | null) {
  try { if (value === null) area(key).removeItem(key); else area(key).setItem(key, value); }
  catch { if (value === null) memory.delete(key); else memory.set(key, value); }
  window.dispatchEvent(new Event(CHANGED));
}
function subscribe(callback: () => void) {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  const names = [CHANGED, MOTION, "storage"];
  names.forEach(name => window.addEventListener(name, callback));
  still.addEventListener("change", callback);
  return () => { names.forEach(name => window.removeEventListener(name, callback)); still.removeEventListener("change", callback); };
}
const readSeen = () => read(SEEN);
const readHidden = () => read(HIDDEN) === "yes";
/** For the menu under the student's name. */
export const useGuideHidden = () => useSyncExternalStore(subscribe, readHidden, () => false);
const readStill = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches || read(MOTION) === "off";
function readStep(): number | null {
  const step = Number(read(STEP) ?? NaN);
  return Number.isInteger(step) && step >= 0 && step <= LAST_STEP ? step : null;
}
/** How long a stop waits for its part of the page before the card is shown without a highlight. */
const PATIENCE = 1500;
/** The page the tour is on its way to; any other page change means the person went somewhere themselves. */
let going: string | null = null;
const endTour = () => { going = null; write(STEP, null); };
/** Used by the search menu: shows the robot again if it was hidden, and opens its menu. */
export function openGuide() { write(HIDDEN, null); write(SEEN, "seen"); window.dispatchEvent(new Event(OPEN)); }

const visible = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)].find(element => element.getClientRects().length > 0 && !element.closest("[inert]")) ?? null;
const boxOf = (element: Element): Box => { const { left, top, width, height } = element.getBoundingClientRect(); return { left, top, width, height }; };

function Tour({ step, still }: { step: number; still: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const card = useRef<HTMLElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const [place, setPlace] = useState<{ step: number; spot: Box | null; card: { left: number; top: number } | null } | null>(null);
  const stop = stops[step - 1];
  const here = !stop || stop.href === pathname;
  const ready = place?.step === step && here;
  const text = stop ?? (step === 0 ? intro : outro);

  useEffect(() => {
    if (here) { going = null; return; }
    if (going !== stop.href) { endTour(); return; }
    // The page did not open (for example, the connection dropped): give the person their page back.
    const timer = setTimeout(endTour, 20000);
    return () => clearTimeout(timer);
  }, [here, stop]);

  useEffect(() => {
    // Back and forward buttons leave the tour instead of fighting it.
    window.addEventListener("popstate", endTour);
    return () => window.removeEventListener("popstate", endTour);
  }, []);

  useEffect(() => {
    if (!here) return;
    let target: HTMLElement | null = null, frame = 0;
    const began = performance.now(), timers: ReturnType<typeof setTimeout>[] = [];
    const settle = () => {
      if (!dialog.current || !card.current) return;
      const size = { width: card.current.offsetWidth, height: card.current.offsetHeight }, view = { width: document.documentElement.clientWidth, height: window.innerHeight };
      setPlace({ step, ...(target?.isConnected ? placeCard(boxOf(target), size, view) : { spot: null, card: null }) });
    };
    const update = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(settle); };
    const watcher = new ResizeObserver(update);
    let shown = false;
    const show = () => {
      if (shown || !dialog.current) return;
      shown = true;
      if (!dialog.current.open) dialog.current.showModal();
      settle();
      next.current?.focus({ preventScroll: true });
      watcher.observe(document.body);
      window.addEventListener("resize", update);
      window.addEventListener("scroll", update, { passive: true, capture: true });
    };
    const reveal = () => {
      show(); // The card has no size until the dialog is open.
      if (!target || !card.current) return;
      const by = scrollNeeded(boxOf(target), { width: card.current.offsetWidth, height: card.current.offsetHeight }, { width: document.documentElement.clientWidth, height: window.innerHeight });
      if (by) window.scrollBy({ top: by, behavior: "instant" });
      settle();
      // A page slides in for half a second when it opens; measure again once it stands still.
      timers.push(setTimeout(update, 600));
    };
    // Keeps looking while the stop is open: a slow list appears late, and a list that is drawn again replaces its parts.
    const search = () => {
      if (!stop) { clearInterval(timer); show(); return; }
      if (target?.isConnected) return;
      const lost = target !== null;
      target = visible(stop.target);
      if (target) reveal();
      else if (lost) update();
      else if (performance.now() - began > PATIENCE) show();
    };
    const timer = setInterval(search, 100);
    return () => { clearInterval(timer); timers.forEach(clearTimeout); cancelAnimationFrame(frame); watcher.disconnect(); window.removeEventListener("resize", update); window.removeEventListener("scroll", update, { capture: true }); };
  }, [here, step, stop]);

  const following = stops[step];
  useEffect(() => { if (following) router.prefetch(following.href); }, [following, router]);

  function go(to: number) {
    const href = stops[to - 1]?.href;
    if (href && href !== pathname) {
      if (!canLeavePage()) return;
      going = href;
      router.push(href);
    }
    write(STEP, String(to));
  }
  function finish() {
    if (pathname !== "/account") { if (!canLeavePage()) return; router.push("/account"); }
    endTour();
  }

  return <>
    {!ready && <div className="guide-dim" aria-hidden="true" />}
    <dialog ref={dialog} className="guide-tour" data-ready={ready || undefined} data-plain={!place?.spot || undefined} aria-labelledby={`${id}t`} aria-describedby={`${id}d`} onCancel={event => { event.preventDefault(); endTour(); }}>
      {ready && place.spot && <div className="guide-spot" style={place.spot} aria-hidden="true" />}
      <section ref={card} className="guide-card" data-placed={place?.card ? true : undefined} style={ready && place.card ? place.card : undefined}>
        <div className="guide-card-top"><GuideRobot still={still} /><span>Guide</span>{stop && <em>{step} of {stops.length}</em>}</div>
        <h2 id={`${id}t`}>{text.title}</h2>
        <p id={`${id}d`}>{text.text}</p>
        {stop && <div className="guide-dots" aria-hidden="true">{stops.map((item, index) => <i key={item.href} data-on={index < step || undefined} />)}</div>}
        <div className="guide-card-actions">
          {step <= stops.length && <button type="button" className="text-button" onClick={endTour}>{step ? "Skip tour" : "Not now"}</button>}
          {stop && <button type="button" className="button soft" onClick={() => go(step - 1)}>Back</button>}
          {step > stops.length ? <button ref={next} type="button" className="button primary" onClick={finish}>Go to my profile</button>
            : <button ref={next} type="button" className="button primary" onClick={() => go(step + 1)}>{step === 0 ? "Start" : step === stops.length ? "Finish" : "Next"}</button>}
        </div>
      </section>
    </dialog>
  </>;
}

/** The small robot in the corner: a chat that explains the page, points at things and does small tasks, and the tour. */
export function Guide() {
  const pathname = usePathname();
  const seen = useSyncExternalStore(subscribe, readSeen, () => "seen"), hidden = useSyncExternalStore(subscribe, readHidden, () => true);
  const [justHidden, setJustHidden] = useState(false), undo = useRef<HTMLButtonElement>(null);
  const step = useSyncExternalStore(subscribe, readStep, () => null);
  const still = useSyncExternalStore(subscribe, readStill, () => true);
  const { open, messages } = useRobotChat();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const touring = step !== null;
  const wasTouring = useRef(false);
  const show = useCallback((on: boolean) => changeRobotChat(chat => chat.open === on ? chat : { ...chat, open: on }), []);
  const close = useCallback(() => { show(false); button.current?.focus({ preventScroll: true }); }, [show]);
  /** The highlight needs the page free: the chat steps aside and waits behind the robot. */
  const stepAside = useCallback(() => show(false), [show]);

  useEffect(() => {
    const show = () => changeRobotChat(chat => ({ ...chat, open: true }));
    window.addEventListener(OPEN, show);
    return () => window.removeEventListener(OPEN, show);
  }, []);
  useEffect(() => {
    if (!open) return;
    const key = (event: KeyboardEvent) => { if (event.key === "Escape" && !event.defaultPrevented && panel.current?.contains(document.activeElement)) { event.preventDefault(); close(); } };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [open, close]);
  useEffect(() => { if (!justHidden) return; undo.current?.focus({ preventScroll: true }); const timer = setTimeout(() => setJustHidden(false), 12000); return () => clearTimeout(timer); }, [justHidden]);
  // On a phone the chat covers the page, so following a link closes it.
  const path = useRef(pathname);
  useEffect(() => { if (path.current !== pathname) { path.current = pathname; if (window.matchMedia("(max-width: 760px)").matches) show(false); } }, [pathname, show]);
  useEffect(() => { if (wasTouring.current && !touring) button.current?.focus({ preventScroll: true }); wasTouring.current = touring; }, [touring]);

  // The assistant's own page is the same chat, so the robot stays away there. "Show me" still works.
  if (pathname === "/career-assistant") return <PointAt onStart={stepAside} />;
  if (touring) return <Tour step={step} still={still} />;
  if (hidden) return <><PointAt onStart={stepAside} />{justHidden && <div className="guide"><div className="guide-gone" role="status">
    <p>The guide is hidden for this visit. You can also bring it back from the menu under your name.</p>
    <button ref={undo} type="button" className="button soft" onClick={() => { setJustHidden(false); write(HIDDEN, null); requestAnimationFrame(() => button.current?.focus({ preventScroll: true })); }}>Undo</button></div></div>}</>;
  const start = () => { write(SEEN, "seen"); show(false); write(STEP, "0"); };
  const offer = seen === null && !open && (pathname === "/dashboard" || pathname === "/account");

  return <><PointAt onStart={stepAside} /><div className="guide">
    {offer && <div className="guide-offer" role="group" aria-label="Tour offer"><p>New here? I can show you around.</p>
      <div><button type="button" className="button primary" onClick={start}>Show me around</button><button type="button" className="text-button" onClick={() => write(SEEN, "seen")}>No thanks</button></div></div>}
    {open && <div ref={panel} className="guide-panel robot-chat" id={`${id}p`} role="dialog" aria-labelledby={`${id}h`}>
      <RobotChatPanel id={`${id}h`} still={still} onClose={close}>{ask => <>
        <div className="guide-choices">
          {helpKey(pathname) && <button type="button" onClick={() => ask("Explain this page")}><AppIcon name="eye" size={22} /><span><b>Explain this page</b><small>What it does and what each part is for</small></span></button>}
          <button type="button" onClick={start}><AppIcon name="compass" size={22} /><span><b>Show me around</b><small>6 stops, about 2 minutes</small></span></button>
        </div>
        <button type="button" className="text-button guide-hide" onClick={() => { show(false); setJustHidden(true); write(HIDDEN, "yes"); }}>Hide the guide</button>
        <small className="guide-note">Only for this visit. The menu under your name brings it back.</small></>}</RobotChatPanel>
    </div>}
    <button ref={button} type="button" className="guide-button" aria-label="Guide" aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? `${id}p` : undefined} data-talk={!open && messages.length > 0 || undefined}
      onClick={() => { if (!open) { write(SEEN, "seen"); show(true); } else close(); }}><GuideRobot still={still} watch /></button>
  </div></>;
}
