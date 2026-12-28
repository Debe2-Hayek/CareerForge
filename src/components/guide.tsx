"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { LAST_STEP, intro, outro, pageHelp, placeCard, scrollNeeded, stops, type Box } from "@/lib/guide";
import { AppIcon } from "./app-icons";
import { GuideRobot } from "./guide-robot";
import { canLeavePage } from "./unsaved-profile-guard";

// What this browser remembers: whether the tour was offered and whether the robot is hidden (localStorage), and the step
// of a running tour (this tab only). Every page draws its own frame, so the tour's place has to outlive the component.
const SEEN = "careerforge-guide", STEP = "careerforge-guide-step", CHANGED = "careerforge-guide", OPEN = "careerforge-guide-open", MOTION = "careerforge-motion";
const memory = new Map<string, string>();
const area = (key: string) => key === STEP ? sessionStorage : localStorage;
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
export function openGuide() { write(SEEN, "seen"); window.dispatchEvent(new Event(OPEN)); }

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

/** The small robot in the corner: a short tour, help for the page you are on, and the way to the AI assistant. */
export function Guide() {
  const pathname = usePathname();
  const seen = useSyncExternalStore(subscribe, readSeen, () => "hidden");
  const step = useSyncExternalStore(subscribe, readStep, () => null);
  const still = useSyncExternalStore(subscribe, readStill, () => true);
  const [view, setView] = useState<"closed" | "menu" | "page">("closed");
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const help = pageHelp[pathname];
  const touring = step !== null;
  const wasTouring = useRef(false);
  const close = useCallback((back = true) => { setView("closed"); if (back) button.current?.focus({ preventScroll: true }); }, []);

  useEffect(() => {
    const open = () => setView("menu");
    window.addEventListener(OPEN, open);
    return () => window.removeEventListener(OPEN, open);
  }, []);
  useEffect(() => {
    if (view === "closed") return;
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); close(); } };
    const outside = (event: PointerEvent) => { const at = event.target as Node; if (!panel.current?.contains(at) && !button.current?.contains(at)) close(false); };
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", outside);
    return () => { document.removeEventListener("keydown", key); document.removeEventListener("pointerdown", outside); };
  }, [view, close]);
  // The keyboard goes into the panel when it opens, and back to the robot after the tour.
  useLayoutEffect(() => { if (view !== "closed") panel.current?.querySelector<HTMLElement>("button, a")?.focus({ preventScroll: true }); }, [view, seen]);
  useEffect(() => { if (wasTouring.current && !touring) button.current?.focus({ preventScroll: true }); wasTouring.current = touring; }, [touring]);

  if (touring) return <Tour step={step} still={still} />;
  if (seen === "hidden") return null;
  const start = () => { write(SEEN, "seen"); setView("closed"); write(STEP, "0"); };
  const offer = seen === null && view === "closed" && (pathname === "/dashboard" || pathname === "/account");

  return <div className="guide">
    {offer && <div className="guide-offer" role="group" aria-label="Tour offer"><p>New here? I can show you around.</p>
      <div><button type="button" className="button primary" onClick={start}>Show me around</button><button type="button" className="text-button" onClick={() => write(SEEN, "seen")}>No thanks</button></div></div>}
    {view !== "closed" && <div ref={panel} className="guide-panel" id={`${id}p`} role="dialog" aria-labelledby={`${id}h`}>
      {view === "page" && help ? <>
        <h2 id={`${id}h`}>{help.name}</h2>
        <p>{help.about}</p>
        <dl><div><dt>Where to start</dt><dd>{help.start}</dd></div><div><dt>Tip</dt><dd>{help.tip}</dd></div></dl>
        <button type="button" className="text-button" onClick={() => setView("menu")}><AppIcon name="back" size={15} />All help</button>
      </> : <>
        <h2 id={`${id}h`}>Hi, need a hand?</h2>
        <p>I can show you how CareerForge works.</p>
        <div className="guide-choices">
          <button type="button" onClick={start}><AppIcon name="compass" size={22} /><span><b>Show me around</b><small>6 stops, about 2 minutes</small></span></button>
          {help && <button type="button" onClick={() => setView("page")}><AppIcon name="eye" size={22} /><span><b>Explain this page</b><small>What it does and where to start</small></span></button>}
          <Link href="/career-assistant"><AppIcon name="assistant" size={22} /><span><b>Ask a question</b><small>Opens the AI assistant</small></span></Link>
        </div>
        <button type="button" className="text-button guide-hide" onClick={() => { write(SEEN, "hidden"); setView("closed"); document.querySelector<HTMLElement>(".cmdk-trigger")?.focus(); }}>Hide the guide</button>
        <small className="guide-note">To bring it back, search for &quot;guide&quot; at the top.</small>
      </>}
    </div>}
    <button ref={button} type="button" className="guide-button" aria-label="Guide" aria-haspopup="dialog" aria-expanded={view !== "closed"} aria-controls={view !== "closed" ? `${id}p` : undefined}
      onClick={() => { if (view === "closed") { write(SEEN, "seen"); setView("menu"); } else close(); }}><GuideRobot still={still} watch /></button>
  </div>;
}
