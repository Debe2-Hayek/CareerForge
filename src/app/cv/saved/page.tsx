import type { Metadata } from "next";
import Link from "next/link";
import { AppIcon } from "@/components/app-icons";
import { redirect } from "next/navigation";
import { authorizeProfile } from "@/lib/account/server";
import { ProfileCV } from "@/components/profile-cv";
import { PrintCV } from "@/components/print-cv";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { eligibleCVSkills, readSkillResults } from "@/lib/skill-checks";
import { AppShell } from "@/components/app-shell";
import { readProfileHistory } from "@/lib/profile-history-server";
import type { ProfileHistory } from "@/lib/profile-history";
import type { ClaimItem } from "@/lib/claims/model";
import { readClaimsOverview } from "@/lib/claims/server";
import { siteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Private CV preview — CareerForge", robots: { index: false, follow: false } };

export default async function CVPage() {
  if (!(await cookies()).getAll().some(cookie => cookie.name.startsWith("sb-"))) redirect("/login");
  let access;
  let profile;
  let history: ProfileHistory | undefined;
  let passedSkills: string[] = [];
  let claims: ClaimItem[] = [];
  let trustUrl: string | null = null;
  try {
    access = await authorizeProfile();
    if (access) {
      profile = await access.read();
      if (profile) {
        const client = await createClient();
        const [results, savedHistory, claimItems, trustPage] = await Promise.all([
          readSkillResults(client, access.userId), readProfileHistory(access.userId),
          // Trust marks are optional: without them the CV shows every entry as self-reported.
          readClaimsOverview(client, access.userId, profile.skills).catch(() => []),
          client.from("trust_pages").select("slug,enabled").eq("user_id", access.userId).maybeSingle()
        ]);
        claims = claimItems;
        trustUrl = trustPage.data?.enabled ? siteUrl(`/v/${trustPage.data.slug}`) : null;
        if (!savedHistory) throw new Error("Saved history unavailable");
        passedSkills = eligibleCVSkills(profile.skills, results);
        history = savedHistory;
      }
    }
  } catch {
    return <AppShell pageTitle="My CV" privateAccount><div className="empty-state"><h1>Your CV is temporarily unavailable.</h1><p>We could not load your saved private profile. Please try again.</p><Link className="button primary" href="/cv/saved">Try again</Link><Link className="text-button" href="/account">Back to profile</Link></div></AppShell>;
  }
  if (!access) redirect("/login");
  if (!profile?.name.trim()) return <AppShell pageTitle="My CV" privateAccount><div className="empty-state"><h1>Start with your profile.</h1><p>Save your name and the details you want included before creating a CV preview.</p><Link className="button primary" href="/account">Edit your profile</Link></div></AppShell>;
  return <AppShell pageTitle="My CV" privateAccount displayName={profile.name}><div className="cv-page"><div className="cv-tools">
      <Link className="back-link" href="/account"><AppIcon name="arrow" />My profile</Link>
      <div className="page-heading"><div><h1>Your simple CV</h1><p>Made from your saved profile. Print it, or choose “Save as PDF” in the print window.</p></div>
        <div className="heading-actions"><Link className="button soft" href="/documents">Design a CV instead</Link><PrintCV /></div></div>
      <details className="workspace-data-note cv-note"><summary>What appears here, and how to change it</summary>
        <ul>
          <li>Your story, project and education come from <Link href="/account">My profile</Link>. Jobs and degrees come from <Link href="/account/history">Education &amp; experience</Link>.</li>
          <li>Only skills you proved are printed: {passedSkills.length} of {profile.skills.length} now. <Link href="/skill-checks">Take a skill check</Link> to add more.</li>
          <li>A tick means CareerForge reviewed the proof. Turn on sharing on the <Link href="/account/verification">Verify page</Link> to print a link where employers can confirm it.</li>
        </ul></details>
    </div>
    <ProfileCV profile={profile} passedSkills={passedSkills} history={history} claims={claims} trustUrl={trustUrl} /></div></AppShell>;
}
