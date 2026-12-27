import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { ApplicationInsights } from "@/components/application-insights";
import { readInsights } from "@/lib/application-insights/server";
import { signedInClient } from "@/lib/cv-analysis/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Application insights - CareerForge", robots: { index: false, follow: false } };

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
  if (!data) return <AppShell pageTitle="Application insights" privateAccount><div className="empty-state"><h1>Application insights are temporarily unavailable.</h1><p>We could not load your tracker.</p><Link href="/application-insights" className="button primary">Try again</Link></div></AppShell>;
  return <AppShell pageTitle="Application insights" privateAccount displayName={data.name}>
    <div className="account-content">
      <div className="page-heading"><div><p className="eyebrow">Application insights</p><h1>See what works<span>.</span></h1><p>Who replies, where applications stop and what to do next, counted from your own tracker.</p></div><Link href="/applications" className="button soft">Open my tracker</Link></div>
      <ApplicationInsights {...data} />
    </div>
  </AppShell>;
}
