import Link from "next/link";
import { ApplicationsHeading } from "@/components/applications-heading";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { ApplicationInsights } from "@/components/application-insights";
import { readInsights } from "@/lib/application-insights/server";
import { signedInClient } from "@/lib/cv-analysis/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "My results - CareerForge", robots: { index: false, follow: false } };

export default async function Page() {
  if (!(await cookies()).getAll().some(cookie => cookie.name.startsWith("sb-"))) redirect("/login");
  let data: Awaited<ReturnType<typeof readInsights>> | null = null;
  let signedOut = false;
  try {
    const session = await signedInClient();
    if (!session) signedOut = true;
    else data = await readInsights(session.client, session.userId);
  } catch { data = null; }
  if (signedOut) redirect("/login");
  if (!data) return <AppShell pageTitle="Applications" privateAccount><div className="empty-state"><h1>Your results are temporarily unavailable.</h1><p>We could not load your jobs.</p><Link href="/applications/results" className="button primary">Try again</Link></div></AppShell>;
  return <AppShell pageTitle="Applications" privateAccount displayName={data.name}>
    <div className="account-content">
      <ApplicationsHeading view="results" text="Who replies to you, and what would help most. Counted from your own jobs." />
      <ApplicationInsights name={data.name} today={data.today} real={data.real} practice={data.practice} />
    </div>
  </AppShell>;
}
