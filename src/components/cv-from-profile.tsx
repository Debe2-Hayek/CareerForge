"use client";

import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import type { ProfileCv } from "@/lib/cv-from-profile";
import { AppIcon, type IconName } from "./app-icons";
import styles from "./cv-to-profile.module.css";

function Line({ icon, title, children, actions }: { icon: IconName; title: string; children: ReactNode; actions: ReactNode }) {
  return <section className={styles.offer} aria-labelledby="cv-from-profile">
    <span className={styles.icon} aria-hidden="true"><AppIcon name={icon} /></span>
    <div><h2 id="cv-from-profile">{title}</h2><p>{children}</p></div>
    <div className={styles.actions}>{actions}</div>
  </section>;
}

/** The first thing a student without a CV sees in the builder: make it from My profile, so nothing is written twice. */
export function StartCv({ profile, busy, onMake, onNotes }: { profile: ProfileCv; busy: boolean; onMake: () => void; onNotes: () => void }) {
  const notes = <button type="button" className="text-button" onClick={onNotes} disabled={busy}>Write notes instead</button>;
  return profile.ready
    ? <Line icon="profile" title="Make your CV from My profile" actions={<><button type="button" className="button primary" onClick={onMake} disabled={busy}>{busy ? "Making it…" : "Make my CV"}</button>{notes}</>}>
      It already has {profile.has.join(", ")}. You can change every word afterwards. Below is only an example.
    </Line>
    : <Line icon="profile" title="Start in My profile" actions={<><Link href="/account" className="button primary">Fill in My profile</Link>{notes}</>}>
      Write about yourself once. Then one press makes your CV from it. Below is only an example.
    </Line>;
}

/** After it is made: what to do now, and what would make it better. */
export function CvMade({ missing, onClose }: { missing: ProfileCv["missing"]; onClose: () => void }) {
  return <Line icon="checks" title="Your CV is ready" actions={<button type="button" className="button soft" onClick={onClose}>OK</button>}>
    Click any text to change it. It saves by itself.{missing.length > 0 && <> To make it stronger, add {missing.map((item, i) => <span key={item.what}>{i ? i === missing.length - 1 ? " and " : ", " : ""}<Link href={item.href}>{item.what}</Link></span>)} in My profile.</>}
  </Line>;
}

/** Replacing a CV that exists: said in plain words first, and the one before is kept. */
export function AskAgain({ isPublic, busy, onYes, onNo }: { isPublic: boolean; busy: boolean; onYes: () => void; onNo: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className={`${styles.dialog} ${styles.small}`} aria-labelledby="cv-again" onCancel={event => { event.preventDefault(); if (!busy) onNo(); }}>
    <div className={styles.note}>
      <h2 id="cv-again">Make your CV again from My profile?</h2>
      <p>The words in your CV change to what My profile says now. Your style, colours and photo stay. The CV you have now is kept under Versions, so you can bring it back.{isPublic && " Your live site stays as it is until you update it."}</p>
      <div className={styles.actions}><button type="button" className="button primary" onClick={onYes} disabled={busy}>{busy ? "Making it…" : "Make it again"}</button><button type="button" className="text-button" onClick={onNo} disabled={busy}>Keep my CV</button></div>
    </div>
  </dialog>;
}
