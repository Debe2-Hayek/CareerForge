import Link from "next/link";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { JobApplication } from "@/components/job-application";
import { builderFonts } from "@/lib/builder-fonts";
import { aiProvider } from "@/lib/ai/server";
import { readJobPage } from "@/lib/application-agent/server";
import { signedInClient } from "@/lib/cv-analysis/server";
import { jobIdSchema } from "@/lib/tracker/schemas";

export const dynamic = "force-dynamic";
export const metadata = { title: "My application - CareerForge", robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ jobId: string }> }) {
  if (!(await cookies()).getAll().some(cookie => cookie.name.startsWith("sb-"))) redirect("/login");
  const id = jobIdSchema.safeParse((await params).jobId);
  if (!id.success) notFound();
  let data: Awaited<ReturnType<typeof readJobPage>> = null;
  let signedOut = false, failed = false;
  try {
    const session = await signedInClient();
    if (!session) signedOut = true;
    else data = await readJobPage(session.client, session.userId, id.data);
  } catch { failed = true; }
  if (signedOut) redirect("/login");
  if (!data) return <AppShell pageTitle="Applications" privateAccount><div className="empty-state">
    <h1>{failed ? "This job could not be opened." : "This job is not here any more."}</h1>
    <p>{failed ? "We could not load it. Please try again in a moment." : "The listing is gone, and you have nothing written for it."}</p>
    {failed && <Link href={`/applications/${id.data}`} className="button primary">Try again</Link>}<Link href="/applications" className="text-button">My jobs</Link>
  </div></AppShell>;
  return <AppShell pageTitle="Applications" privateAccount displayName={data.name}>
    <div className={`account-content ${builderFonts}`}><JobApplication key={id.data} {...data} available={aiProvider() !== null} /></div>
  </AppShell>;
}
