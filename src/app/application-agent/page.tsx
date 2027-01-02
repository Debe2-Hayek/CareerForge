import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { ApplicationAgent } from "@/components/application-agent";
import { builderFonts } from "@/lib/builder-fonts";
import { aiProvider } from "@/lib/ai/server";
import { readAgentPage } from "@/lib/application-agent/server";
import { signedInClient } from "@/lib/cv-analysis/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Application agent - CareerForge", robots: { index: false, follow: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ job?: string | string[] }> }) {
  if (!(await cookies()).getAll().some(cookie => cookie.name.startsWith("sb-"))) redirect("/login");
  const query = await searchParams;
  const requested = typeof query.job === "string" ? query.job : null;
  let data: Awaited<ReturnType<typeof readAgentPage>> | null = null;
  let signedOut = false;
  try {
    const session = await signedInClient();
    if (!session) signedOut = true;
    else data = await readAgentPage(session.client, session.userId, requested);
  } catch { data = null; }
  if (signedOut) redirect("/login");
  if (!data) return <AppShell pageTitle="Application agent" privateAccount><div className="empty-state"><h1>The Application agent is temporarily unavailable.</h1><p>We could not load your profile or saved jobs.</p><Link href="/application-agent" className="button primary">Try again</Link></div></AppShell>;
  return <AppShell pageTitle="Application agent" privateAccount displayName={data.name}>
    <div className={`account-content ${builderFonts}`}>
      <div className="page-heading"><div><h1>Prepare an application</h1><p>Pick a job. You get your CV fitted to it, a cover letter, and what the job asks for. Every sentence is checked against your own facts. Nothing is sent without you.</p></div></div>
      <ApplicationAgent {...data} initialJobId={requested} available={aiProvider() !== null} />
    </div>
  </AppShell>;
}
