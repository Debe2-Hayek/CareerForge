"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { emptyProfile, profileSchema, type AccountProfile } from "@/lib/account/schemas";
import type { BuilderState } from "@/lib/portfolio-site";
import { fromCv, newDetails, type KnownProfile } from "@/lib/profile-from-cv";
import { AppIcon } from "./app-icons";
import { ProfileAutofillReview } from "./profile-autofill-review";
import styles from "./cv-to-profile.module.css";

const LATER = "careerforge-cv-later";
/** A short mark for "these details", so "Not now" is remembered without keeping any of them in the browser. */
const markOf = (details: string[]) => { let hash = 5381; for (const letter of [...details].sort().join("|")) hash = (hash * 33 ^ letter.codePointAt(0)!) >>> 0; return String(hash); };

async function readKnown(): Promise<KnownProfile | null> {
  const get = (path: string) => fetch(path, { cache: "no-store", signal: AbortSignal.timeout(15000) }).then(response => response.ok ? response.json() : null).catch(() => null);
  const [own, education, experience] = await Promise.all([get("/api/v1/profile"), get("/api/v1/education"), get("/api/v1/experience")]);
  // Without the whole picture nothing is offered: a record could be added twice, or a field replaced unseen.
  if (!own || !Array.isArray(education?.records) || !Array.isArray(experience?.records)) return null;
  // A brand-new profile has no name yet, so the form's rules do not accept it. It counts as empty.
  const profile = profileSchema.safeParse(own.profile);
  return { profile: profile.success ? profile.data : { ...emptyProfile, ...own.profile }, education: education.records, experience: experience.records };
}

/** Offers to add what the CV says to My profile. Nothing is saved before the student has looked, ticked and pressed Save. */
export function CvToProfile({ cv, profile, dirty = false, asked = 0, onSaved, onClosed }: {
  cv: BuilderState["data"]; /** The profile as the page shows it; otherwise it is read here. */ profile?: AccountProfile; /** The form on the page has unsaved edits. */ dirty?: boolean;
  /** Goes up each time the student asks for it in the menu. */ asked?: number; onSaved?: (profile: AccountProfile) => void; onClosed?: () => void;
}) {
  const [known, setKnown] = useState<KnownProfile | null>(null);
  const [open, setOpen] = useState<KnownProfile | "failed" | null>(null);
  const [later, setLater] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const shown = useRef(profile);
  useEffect(() => { shown.current = profile; }, [profile]);
  /** Always with fresh records, so something added on another page is not offered again. */
  const start = useCallback(() => readKnown().then(found => setOpen(found ? { ...found, profile: shown.current ?? found.profile } : "failed")), []);
  useEffect(() => { void readKnown().then(found => { setKnown(found); try { setLater(localStorage.getItem(LATER)); } catch { /* no storage: the offer simply stays */ } }); }, []);
  useEffect(() => { if (asked) void start(); }, [asked, start]);
  useEffect(() => { if (open && !dialog.current?.open) dialog.current?.showModal(); }, [open]);

  const details = useMemo(() => { const now = known && { ...known, profile: profile ?? known.profile }; return now ? newDetails(fromCv(cv, now), now.profile) : []; }, [cv, known, profile]);
  const mark = markOf(details);
  // The list stays as it was opened: a saved line must not vanish while the student is reading it.
  const found = useMemo(() => open && open !== "failed" ? fromCv(cv, open) : null, [cv, open]);
  const close = () => { dialog.current?.close(); setOpen(null); void readKnown().then(setKnown); onClosed?.(); };
  return <>
    {details.length > 0 && later !== mark && <section className={styles.offer} aria-labelledby="cv-to-profile">
      <span className={styles.icon} aria-hidden="true"><AppIcon name="profile" /></span>
      <div><h2 id="cv-to-profile">Add your CV to My profile?</h2><p>{details.length === 1 ? "1 detail is" : `${details.length} details are`} not in your profile yet. Job matches use your profile. You choose what to add.</p></div>
      <div className={styles.actions}><button type="button" className="button primary" onClick={() => void start()}>Look and choose</button>
        <button type="button" className="text-button" onClick={() => { setLater(mark); try { localStorage.setItem(LATER, mark); } catch { /* remembered until the page closes */ } }}>Not now</button></div>
    </section>}
    {open && <dialog ref={dialog} className={styles.dialog} aria-label="Add your CV to My profile" onCancel={event => { event.preventDefault(); close(); }}>
      {open === "failed" ? <div className={styles.note}><h2>Your profile could not be read</h2><p>Nothing was changed. Check your connection and try again.</p><button type="button" className="button primary" onClick={close}>OK</button></div>
        : found ? <ProfileAutofillReview source="builder" note="Your email, phone, links and photo stay in the CV only." after={!profile && <Link href="/account" className="button soft">Open My profile</Link>} result={found} cached={false} remaining={null} profile={open.profile} dirty={dirty} onSaved={saved => onSaved?.(saved)} onDiscard={close} />
        : <div className={styles.note}><h2>This is still the example person</h2><p>The CV has the example&apos;s email. Write your own notes and press Generate, or click the text and change it. Then you can add it to My profile.</p><button type="button" className="button primary" onClick={close}>OK</button></div>}
    </dialog>}
  </>;
}
