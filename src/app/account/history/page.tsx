import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { displayName } from "@/lib/account/display-name";
import { ProfileHistoryEditor } from "@/components/profile-history-editor";
import { authorizeHistory } from "@/lib/profile-history-server";
import { ProfileLanguages } from "@/components/profile-languages";
import { readLanguages } from "@/lib/languages-server";
import { createClient } from "@/lib/supabase/server";
import type { ProfileLanguage } from "@/lib/languages";

export const dynamic = "force-dynamic";
export const metadata = { title: "Education, experience & languages - CareerForge", robots: { index: false, follow: false } };

export default async function Page() {
  if (!(await cookies()).getAll().some(cookie => cookie.name.startsWith("sb-"))) redirect("/login");
  const name = displayName();
  let access;
  let history;
  let languages: ProfileLanguage[] | null = null;
  try {
    access = await authorizeHistory();
    if (access) {
      history = await access.readAll();
      // Languages load separately so a problem there never hides education and experience.
      languages = await readLanguages(await createClient(), access.userId).catch(() => null);
    }
  } catch {
    return <AppShell pageTitle="Profile details" privateAccount><div className="empty-state"><h1>Your profile details are temporarily unavailable.</h1><p>We could not confirm your saved records. Please try again.</p><Link href="/account/history" className="button primary">Try again</Link><Link href="/account" className="text-button">Back to profile</Link></div></AppShell>;
  }
  if (!access) redirect("/login");
  if (!history) throw new Error("Profile history unavailable");
  return <AppShell pageTitle="Profile details" privateAccount displayName={await name}>
    <ProfileHistoryEditor initial={history} />
    <div className="profile-history-page profile-languages-page">
      {languages ? <ProfileLanguages initial={languages} /> : <p className="notice">Your languages could not be loaded right now. Reload the page to try again.</p>}
    </div>
  </AppShell>;
}
