import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { AppShell } from "@/components/app-shell";
import { CvVersions } from "@/components/cv-versions";
import { displayName } from "@/lib/account/display-name";
import { builderFonts } from "@/lib/builder-fonts";
import type { CvVersionList } from "@/lib/cv-versions";
import { authorizeCvVersions } from "@/lib/cv-versions-server";
import { openOwnPortfolioSite } from "@/lib/portfolio-site-server";
import type { BuilderState } from "@/lib/portfolio-site";

export const dynamic = "force-dynamic";
export const metadata = { title: "CV versions - CareerForge", robots: { index: false, follow: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ version?: string | string[] }> }) {
  if (!(await cookies()).getAll().some(cookie => cookie.name.startsWith("sb-"))) redirect("/login");
  const name = displayName();
  const asked = z.uuid().safeParse((await searchParams).version);
  let list: CvVersionList, state: BuilderState | null;
  let signedIn = true;
  try {
    const access = await authorizeCvVersions();
    signedIn = access !== null;
    if (!access) throw new Error("Signed out");
    [list, state] = await Promise.all([access.list(), asked.success ? access.open(asked.data) : openOwnPortfolioSite().then(own => own.signedIn ? own.site?.draft ?? null : null)]);
  } catch {
    if (!signedIn) redirect("/login");
    return <AppShell pageTitle="CV versions" privateAccount>
      <div className="empty-state"><h1>Your versions are temporarily unavailable.</h1><p>Your CV itself is safe. Please try again.</p><Link href="/documents/versions" className="button primary">Try again</Link></div>
    </AppShell>;
  }
  const selected = asked.success ? asked.data : null;
  return <AppShell pageTitle="CV versions" privateAccount displayName={await name}>
    {/* A new version is a new form, so nothing typed for one can end up on another. */}
    <div className={builderFonts}><CvVersions key={selected ?? "now"} list={list} selected={selected} state={state} /></div>
  </AppShell>;
}
