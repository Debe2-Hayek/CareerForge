"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AppIcon, type IconName } from "./app-icons";
import { setRingPlaying, useRingMode } from "./workshops/hooks";
import styles from "./screen-search.module.css";

export type Screen = { name: string; icon: IconName; phone?: boolean; view: ReactNode };
export type Wish = { id: string; text: string; href: string; cta: string; screens: Screen[] };

/** Milliseconds: one typed letter, one deleted letter, and how long a finished sentence stays. */
const TYPE = 55, ERASE = 26, STAY = 4200;

/**
 * "Say what you need": a sentence types itself, and the row of CareerForge screens below drifts past and turns into the
 * screens for that sentence. The row is one track shown twice, moved by CSS only; each place keeps its size, so a new
 * set fades in place, one screen after another. It keeps moving under the pointer and rests only off screen; it has a pause button, and with reduced
 * motion it stands still and can be scrolled. The buttons do the same by hand.
 */
export function ScreenSearch({ wishes }: { wishes: readonly Wish[] }) {
  const [active, setActive] = useState(0);
  const [before, setBefore] = useState<number | null>(null);
  const [typed, setTyped] = useState(wishes[0].text);
  const [target, setTarget] = useState(0);
  const [visible, setVisible] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const mode = useRingMode();
  const playing = mode === "playing" && visible;

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.2 });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const show = useCallback((index: number) => { setActive(current => { if (current !== index) setBefore(current); return index; }); }, []);

  // One small step at a time: erase what does not fit, type the new sentence, then change the screens.
  const goal = wishes[target].text;
  useEffect(() => {
    if (typed === goal) {
      if (!playing) return;
      const timer = setTimeout(() => setTarget(current => (current + 1) % wishes.length), STAY);
      return () => clearTimeout(timer);
    }
    if (!visible) return;
    const typing = goal.startsWith(typed);
    const timer = setTimeout(() => {
      const next = typing ? goal.slice(0, typed.length + 1) : typed.slice(0, -1);
      setTyped(next);
      if (next === goal) show(target);
    }, typing ? TYPE : ERASE);
    return () => clearTimeout(timer);
  }, [typed, goal, target, playing, visible, show, wishes.length]);

  function choose(index: number) {
    setTarget(index);
    // With reduced motion nothing types: the sentence and its screens are simply there.
    if (mode === "still") { setTyped(wishes[index].text); show(index); }
  }

  const wish = wishes[active], done = typed === goal;
  return <div className={styles.root} ref={root}>
    <div className={styles.bar}>
      <p className={styles.query} aria-hidden="true"><span className={styles.mark} data-done={done || undefined}><AppIcon name="search" /><i /></span><span>{typed}</span><b data-blink={done || undefined} /></p>
    </div>

    <div className={styles.window} role="region" aria-label="Example screens" tabIndex={0} data-moving={playing || undefined}>
      <div className={styles.track} aria-hidden="true">
        {[0, 1].map(copy => <ul key={copy}>
          {wish.screens.map((screen, place) => {
            const old = before === null ? null : wishes[before].screens[place];
            return <li key={place} data-phone={screen.phone || undefined} style={{ "--turn": `${place * 90}ms` } as CSSProperties}>
              {old && <Face key={`old-${before}-${active}`} screen={old} leaving />}
              <Face key={`new-${active}`} screen={screen} entering={before !== null} />
            </li>;
          })}
        </ul>)}
      </div>
    </div>

    <div className={styles.controls}>
      <div role="group" aria-label="What do you need?">{wishes.map((item, index) => <button key={item.id} type="button" aria-pressed={index === target} onClick={() => choose(index)}>{item.text}</button>)}</div>
      <div>
        {mode !== "still" && <button type="button" className={styles.pause} aria-label={mode === "playing" ? "Stop the screens moving" : "Let the screens move"} onClick={() => setRingPlaying(mode !== "playing")}>
          <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d={mode === "playing" ? "M6.5 5h3.6v14H6.5z M13.9 5h3.6v14h-3.6z" : "M8 5l11 7-11 7z"} /></svg></button>}
        <Link href={wish.href} className="button primary">{wish.cta}</Link>
      </div>
    </div>
    <p className={styles.note}>Example screens from CareerForge with an invented person.</p>
  </div>;
}

function Face({ screen, entering = false, leaving = false }: { screen: Screen; entering?: boolean; leaving?: boolean }) {
  return <div className={styles.face} data-entering={entering || undefined} data-leaving={leaving || undefined}>
    <span className={styles.badge}><AppIcon name={screen.icon} /></span>
    {screen.view}
  </div>;
}
