"use client";

import Link from "next/link";
import { AppIcon, Tick } from "./app-icons";
import { AppShell } from "./app-shell";
import type { BuilderState } from "@/lib/portfolio-site";
import { CvToProfile } from "./cv-to-profile";
import { ProfileCVStart } from "./profile-cv-start";
import { ProfileTabs } from "./page-tabs";
import { enoughForCv, ProfileOverview } from "./profile-overview";
import { onSavedChange, useUnsavedProfileGuard } from "./unsaved-profile-guard";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { profileSchema, type AccountProfile } from "@/lib/account/schemas";
import { profileStrength, type StrengthCounts } from "@/lib/profile-strength";
import type { ClaimStatus } from "@/lib/claims/model";
import { JOB_SKILLS } from "@/lib/jobs/text-signals";
import { checkHref } from "@/lib/skill-checks";
import { FieldCounter, SkillTags } from "./field-helpers";

const subscribeReady = () => () => {};
const list = (value: string) => value.split(",").map(item => item.trim()).filter(Boolean);
function readDraft(form: HTMLFormElement) {
  const fields = new FormData(form);
  const text = (name: string) => String(fields.get(name) ?? "").trim();
  // Skills are the tags, plus anything still typed in the skill box (so nothing typed is lost on save).
  const skills = [...new Map([...list(text("skills")), ...list(text("skillsPending"))].map(skill => [skill.toLowerCase(), skill])).values()];
  return { name: text("name"), headline: text("headline"), location: text("location"), bio: text("bio"), education: text("education"), project: text("project"), skills };
}

/** Field by field, so the order of keys never makes a saved profile look changed. */
const sameDraft = (draft: ReturnType<typeof readDraft>, saved: AccountProfile) =>
  draft.name === saved.name && draft.headline === saved.headline && draft.location === saved.location && draft.bio === saved.bio
  && draft.education === saved.education && draft.project === saved.project && draft.skills.join("|") === saved.skills.join("|");

export type ProfileTrust = { counts: StrengthCounts; skillStatus: Record<string, ClaimStatus>; total: number; confirmed: number; pending: number; provable?: string[] } | null;
/** The CV & Portfolio builder's state, or null when it could not be read. */
export type DocumentsStatus = { hasDraft: boolean; isPublic: boolean; slug: string | null; hasUnpublishedChanges: boolean } | null;

function Section({ id, title, intro, children }: { id: string; title: string; intro: ReactNode; children: ReactNode }) {
  return <section className="profile-section" id={`profile-${id}`} aria-labelledby={`${id}-title`}>
    <div className="profile-section-intro"><h3 id={`${id}-title`}>{title}</h3><p>{intro}</p></div>
    <div className="profile-section-fields form-grid">{children}</div>
  </section>;
}

export function AccountProfileEditor({ profile: initialProfile, email, trust = null, documents = null, cv = null, moreSkills = [] }: { /** What the CV in CV & Portfolio says, to offer it here. */ cv?: BuilderState["data"] | null; /** Skills an admin added to the list. */ moreSkills?: string[]; profile: AccountProfile; email: string; trust?: ProfileTrust; documents?: DocumentsStatus }) {
  const router = useRouter();
  const ready = useSyncExternalStore(subscribeReady, () => true, () => false);
  const [dirty, setDirty] = useState(false);
  useUnsavedProfileGuard(dirty);
  const [profile, setProfile] = useState(initialProfile);
  // A skill added in the robot's chat shows here at once.
  useEffect(() => onSavedChange(change => { if (change.kind === "profile") setProfile(change.profile); }), []);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const counts: StrengthCounts = trust?.counts ?? { education: 0, experience: 0, claims: null };
  // Once the profile is well filled, AI autofill folds away so the page stays calm. Decided when the page
  // opens, not on every save: folding it mid-save would close the AI review before "Saved" can show.
  const [established] = useState(() => profileStrength(profile, counts).percent >= 50);
  const live = documents?.isPublic ? documents.slug : null;
  // One press from a filled profile to a CV; until then the CV page shows how it will look.
  const cvHref = documents && !documents.hasDraft && enoughForCv(profile, counts) ? "/documents?from=profile" : "/documents";
  const needsDocuments = documents !== null && !documents.hasDraft;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const parsed = profileSchema.safeParse(readDraft(event.currentTarget));
    setError(""); setMessage("");
    if (!parsed.success) { setError("Enter your name and check field lengths. Use at most 40 skills of 60 characters each."); return; }
    setPending(true);
    try {
      const response = await fetch("/api/v1/profile", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(parsed.data), signal: AbortSignal.timeout(15000) });
      const result = await response.json();
      if (!response.ok) { setError(result.error?.message ?? "Your profile could not be saved."); return; }
      const validated = profileSchema.safeParse(result.profile);
      if (!validated.success) { setError("The saved profile response could not be verified. Please refresh."); return; }
      setProfile(validated.data);
      setDirty(false);
      setMessage("Your private profile is saved to your account.");
      router.refresh();
    } catch { setError("Unable to save. Check your connection and try again. Your form has not been cleared."); }
    finally { setPending(false); }
  }
  const autofill = <ProfileCVStart disabled={!ready || pending} profile={profile} dirty={dirty} after={needsDocuments && <Link href="/documents?from=profile" className="button primary">Make my CV</Link>} onSaved={saved => { setProfile(saved); setDirty(false); router.refresh(); }} />;

  return <AppShell pageTitle="My profile" displayName={profile.name || "Your account"} privateAccount>
    <div className="account-content profile-page">
      <div className="page-heading profile-heading">
        <div><h1>Your profile</h1><p>Only you can see this page. Your CV, portfolio and job matches are built from it.</p></div>
      </div>
      <ProfileTabs current="/account" proof={trust} />
      {message && <div className="notice" role="status"><span>{message}</span>{needsDocuments
        ? <Link className="text-button" href={cvHref}>Next: make your CV &amp; portfolio <AppIcon name="arrow" /></Link>
        : <Link className="text-button" href="/jobs">See updated matches</Link>}</div>}
      {error && <p className="form-error account-error" role="alert">{error}</p>}

      <ProfileOverview profile={profile} counts={counts} proof={trust} documents={documents} />
      {cv && ready && <CvToProfile cv={cv} profile={profile} dirty={dirty} onSaved={saved => { setProfile(saved); setDirty(false); }} onClosed={() => router.refresh()} />}
      {established
        ? <details className="panel profile-ai-compact" data-guide="profile"><summary><span className="profile-ai-compact-icon" aria-hidden="true"><AppIcon name="spark" /></span><span><strong>Update your profile from a CV</strong><small>Upload a newer one or write what changed. You check every detail.</small></span></summary>{autofill}</details>
        : autofill}

      <div className="profile-layout">
        <form className="panel profile-form" method="post" onInput={event => setDirty(!sameDraft(readDraft(event.currentTarget), profile))}
          onReset={() => { setDirty(false); setError(""); }} onSubmit={save} key={JSON.stringify(profile)} aria-busy={pending || undefined}>
          <div className="profile-form-head"><h2>Your details</h2><p>Your CV and portfolio use these. Only include what you can talk about in an interview.</p></div>
          <fieldset className="profile-fields" disabled={!ready || pending}>
            <Section id="basics" title="The basics" intro="How you appear to employers, on your CV and in job matches.">
              <label>Full name<input id="account-name" name="name" required maxLength={100} autoComplete="name" defaultValue={profile.name} placeholder="e.g. Karim Nassar" /></label>
              <label>Location<input name="location" maxLength={120} autoComplete="address-level2" defaultValue={profile.location} placeholder="e.g. Beirut" /></label>
              <label className="full-field"><span className="field-label-row">Your headline<FieldCounter htmlFor="account-headline" max={160} /></span><input id="account-headline" placeholder="e.g. Junior web developer" name="headline" maxLength={160} defaultValue={profile.headline} /><small>The role you are working toward, in one line.</small></label>
            </Section>
            <Section id="story" title="Your story" intro="A few honest sentences beat a long list. Write the way you would introduce yourself.">
              <label className="full-field"><span className="field-label-row">A little about you<FieldCounter htmlFor="account-bio" max={1000} /></span><textarea id="account-bio" name="bio" rows={4} maxLength={1000} defaultValue={profile.bio} placeholder="What drives you, what you are good at, what you want to do next." /></label>
              <label className="full-field"><span className="field-label-row">Featured project<FieldCounter htmlFor="account-project" max={1000} /></span><textarea id="account-project" placeholder="What did you build, what was your part, and which tools did you use?" name="project" rows={4} maxLength={1000} defaultValue={profile.project} /></label>
            </Section>
            <Section id="education" title="Education" intro={<>A one-line summary for your CV. Add each degree with dates in <Link href="/account/history">Education &amp; experience</Link>.</>}>
              <label className="full-field">Education summary<input name="education" maxLength={240} defaultValue={profile.education} placeholder="e.g. BS Computer Science, 2025" /></label>
            </Section>
            <Section id="skills" title="Skills" intro={<>Tools you have really used. A <span className="tag-proof-inline" aria-hidden="true"><Tick /></span> means it is proven; <Link href="/skill-checks">take a skill check</Link> to earn one.</>}>
              <div className="full-field tag-field-wrap">
                <span className="field-label-row"><label htmlFor="account-skills">Your skills</label><small className="field-counter">{profile.skills.length} saved · up to 40</small></span>
                <SkillTags id="account-skills" name="skills" initial={profile.skills} statusOf={trust?.skillStatus} suggestions={moreSkills.length ? [...JOB_SKILLS, ...moreSkills] : JOB_SKILLS} describedBy="account-skills-help" />
                <small id="account-skills-help">Press Enter after each skill, or paste a list.</small>
                {trust?.provable?.length ? <p className="tag-prove"><span className="tag-proof" aria-hidden="true"><Tick /></span>Prove {trust.provable.length === 1 ? "it" : "them"} with a short check, no time limit: {trust.provable.map((skill, i) => <span key={skill}>{i ? " · " : ""}<Link href={checkHref(skill)}>{skill} check</Link></span>)}</p> : null}
              </div>
            </Section>
          </fieldset>
          <div className="form-footer profile-save-bar" data-dirty={dirty || undefined}>
            <span className="profile-save-state" aria-live="polite">{dirty ? <><i aria-hidden="true" />Unsaved changes</> : "All changes saved"}</span>
            <div className="profile-save-actions">
              {!dirty && <Link href={cvHref} className="text-button">{needsDocuments ? "Make my CV" : "Continue to my CV"} <AppIcon name="arrow" /></Link>}
              {dirty && <button className="button ghost" type="reset" disabled={pending}>Discard</button>}
              <button className="button primary" type="submit" disabled={!ready || pending || !dirty}>{pending ? "Saving…" : "Save profile"}</button>
            </div>
          </div>
        </form>

        <aside className="profile-aside">
          {live && <a className="panel profile-live" href={`/u/${live}`} target="_blank" rel="noopener noreferrer"><span><strong>Your live portfolio</strong><small>/u/{live}</small></span><AppIcon name="external" /><span className="sr-only"> (opens in a new tab)</span></a>}
          <nav className="panel profile-links" aria-label="Profile shortcuts">
            <p className="profile-signin">Signed in as <strong>{email}</strong></p>
            <Link href="/cv/saved"><span>Your simple CV<small>Built from this page</small></span><AppIcon name="arrow" /></Link>
            <Link href="/jobs"><span>Explore your matches<small>Jobs that fit your skills</small></span><AppIcon name="arrow" /></Link>
            <Link href="/account/data"><span>Download your data<small>Everything in one file</small></span><AppIcon name="arrow" /></Link>
            <Link href="/account/delete"><span>Delete your account<small>Remove everything, for good</small></span><AppIcon name="arrow" /></Link>
          </nav>
        </aside>
      </div>
    </div>
  </AppShell>;
}
