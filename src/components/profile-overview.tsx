import Link from "next/link";
import type { AccountProfile } from "@/lib/account/schemas";
import { profileStrength, type StrengthCounts } from "@/lib/profile-strength";
import { AppIcon } from "./app-icons";

const RADIUS = 52;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** What is confirmed so far, and the way to confirm more. Always in the same place, whatever the next step is. */
function Proof({ proof }: { proof: { confirmed: number; pending: number; total: number } | null }) {
  const { confirmed, pending, total } = proof ?? { confirmed: 0, pending: 0, total: 0 };
  const title = !total ? "Verify your profile" : confirmed === total ? "Everything is confirmed" : confirmed ? `${confirmed} of ${total} facts confirmed` : "Nothing is confirmed yet";
  const waiting = pending ? `${pending} ${pending === 1 ? "is" : "are"} waiting for a reviewer.` : "";
  const text = !total ? "Add a skill, a degree or a job. Then prove it with a short check or a certificate." : confirmed === total ? "Share it with employers on one page." : waiting || "Pass a short check or send a certificate. Employers then see a badge.";
  return <div className="overview-proof">
    <span className="overview-proof-icon" aria-hidden="true"><AppIcon name="shield" /></span>
    <div><h3>{title}</h3><p>{text}</p>{total > 0 && <div className="trust-meter" aria-hidden="true"><span style={{ width: `${Math.round(confirmed / total * 100)}%` }} /></div>}</div>
    <Link href="/account/verification" className="button soft">{total > 0 && confirmed === total ? "See my proof" : "Verify my profile"}</Link>
  </div>;
}

/** The profile's headline card: who you are, how strong the profile is, and the one next step. */
export function ProfileOverview({ profile, counts, proof }: { profile: AccountProfile; counts: StrengthCounts; proof: { confirmed: number; pending: number; total: number } | null }) {
  const { percent, steps, next, level, done } = profileStrength(profile, counts);
  const initials = profile.name.split(" ").filter(Boolean).map(word => word[0]).slice(0, 2).join("").toUpperCase() || "CF";
  return <section className="profile-overview" aria-labelledby="profile-strength-title">
    <div className="overview-identity">
      <span className="overview-avatar" aria-hidden="true">{initials}</span>
      <div>
        <h2>{profile.name || "Your name"}</h2>
        <p>{profile.headline || "Add a headline: the role you are working toward."}</p>
        {profile.location && <p>{profile.location}</p>}
      </div>
      <div className="strength-ring" role="img" aria-label={`Profile strength ${percent}%`}>
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle className="ring-track" cx="60" cy="60" r={RADIUS} />
          <circle className="ring-value" cx="60" cy="60" r={RADIUS} strokeDasharray={CIRCUMFERENCE} strokeDashoffset={CIRCUMFERENCE * (1 - percent / 100)} />
        </svg>
        <span><strong>{percent}<small>%</small></strong></span>
      </div>
    </div>

    <div className="overview-next">
      <div>
        <h3 id="profile-strength-title">{next ? next.label : level.title}</h3>
        <p>{next ? `${next.detail} It adds ${next.points}% to your profile strength.` : level.message}</p>
      </div>
      {next ? <Link href={next.href} className="button primary">{next.action} <AppIcon name="arrow" /></Link>
        : <Link href="/cv/saved" className="button primary">See your CV <AppIcon name="arrow" /></Link>}
    </div>

    <Proof proof={proof} />

    <ol className="overview-steps" aria-label={`Profile steps: ${done} of ${steps.length} done`}>
      {steps.map(step => <li key={step.id} data-done={step.done || undefined}>
        <Link href={step.href}>{step.done ? <AppIcon name="check" /> : <b aria-hidden="true">+{step.points}</b>}{step.label}<span className="sr-only">{step.done ? ", done" : `, not done yet, worth ${step.points} points`}</span></Link>
      </li>)}
    </ol>
  </section>;
}
