import Link from "next/link";
import type { AccountProfile } from "@/lib/account/schemas";
import { profileStrength, type StrengthCounts } from "@/lib/profile-strength";
import type { DocumentsStatus } from "./account-profile";
import { AppIcon, type IconName } from "./app-icons";

const RADIUS = 52;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** One line of the way from a profile to a CV: a picture, where it stands, and its button. Always in the same place. */
function Row({ icon, title, text, percent, href, action, main }: { icon: IconName; title: string; text: string; percent?: number; href: string; action: string; /** The bright button: only when nothing in the profile itself comes first. */ main?: boolean }) {
  return <div className="overview-row">
    <span className="overview-row-icon" aria-hidden="true"><AppIcon name={icon} /></span>
    <div><h3>{title}</h3><p>{text}</p>{percent !== undefined && <div className="trust-meter" aria-hidden="true"><span style={{ width: `${percent}%` }} /></div>}</div>
    <Link href={href} className={`button ${main ? "primary" : "soft"}`}>{action}{main && <> <AppIcon name="arrow" /></>}</Link>
  </div>;
}

function ProofRow({ proof }: { proof: { confirmed: number; pending: number; total: number } | null }) {
  const { confirmed, pending, total } = proof ?? { confirmed: 0, pending: 0, total: 0 };
  const all = total > 0 && confirmed === total;
  const title = !total ? "Verify your profile" : all ? "Everything is confirmed" : confirmed ? `${confirmed} of ${total} facts confirmed` : "Nothing is confirmed yet";
  const text = !total ? "Add a skill, a degree or a job. Then prove it with a short check or a certificate." : all ? "Share it with employers on one page."
    : pending ? `${pending} ${pending === 1 ? "is" : "are"} waiting for a reviewer.` : "Pass a short check or send a certificate. Employers then see a badge.";
  return <Row icon="shield" title={title} text={text} percent={total ? Math.round(confirmed / total * 100) : undefined} href="/account/verification" action={all ? "See my proof" : "Verify my profile"} />;
}

/** The same rule as on the CV page: a name, and something to put under it. */
export const enoughForCv = (profile: AccountProfile, counts: StrengthCounts) => !!profile.name.trim() && (counts.education + counts.experience > 0 || !!profile.education.trim() || !!profile.project.trim() || profile.skills.length >= 3);

/** Where the profile leads: the CV and portfolio. `documents` is null when their state could not be read. */
function CvRow({ documents, main, ready }: { documents: DocumentsStatus; main: boolean; ready: boolean }) {
  const [title, text, action] = documents && !documents.hasDraft ? ready ? ["Your profile is enough for a CV", "One press makes it from this page. Then you choose a style and change any word.", "Make my CV"]
      : ["Your CV comes from this page", "Write about yourself here once. Then one press makes your CV.", "See an example"]
    : !documents ? ["CV and portfolio", "Made from your profile. You can edit every word, then download or publish.", "Open my CV"]
    : !documents.isPublic ? ["Your CV draft is saved", "Finish it, then download it or publish it at your own link.", "Continue my CV"]
    : ["Your portfolio is live", documents.hasUnpublishedChanges ? "You have edits that are not on the live site yet." : "Keep your CV and portfolio up to date.", "Edit my CV"];
  return <Row icon="cv" title={title} text={text} href={documents && !documents.hasDraft && ready ? "/documents?from=profile" : "/documents"} action={action} main={main} />;
}

/** The profile's headline card: who you are, how strong the profile is, and the one next step. */
export function ProfileOverview({ profile, counts, proof, documents }: { profile: AccountProfile; counts: StrengthCounts; proof: { confirmed: number; pending: number; total: number } | null; documents: DocumentsStatus }) {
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
      {next && <Link href={next.href} className="button primary">{next.action} <AppIcon name="arrow" /></Link>}
    </div>

    <ProofRow proof={proof} />
    <CvRow documents={documents} main={!next} ready={enoughForCv(profile, counts)} />

    <ol className="overview-steps" aria-label={`Profile steps: ${done} of ${steps.length} done`}>
      {steps.map(step => <li key={step.id} data-done={step.done || undefined}>
        <Link href={step.href}>{step.done ? <AppIcon name="check" /> : <b aria-hidden="true">+{step.points}</b>}{step.label}<span className="sr-only">{step.done ? ", done" : `, not done yet, worth ${step.points} points`}</span></Link>
      </li>)}
    </ol>
  </section>;
}
