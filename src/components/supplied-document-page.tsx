import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { openOwnPortfolioSite } from "@/lib/portfolio-site-server";
import { publicOrigin } from "@/lib/public-origin";
import { displayName } from "@/lib/account/display-name";
import { AppShell } from "./app-shell";
import { SuppliedDocumentBuilder } from "./supplied-document-builder";

export async function SuppliedDocumentPage({ make = false }: { /** The student pressed "Make my CV" in My profile. */ make?: boolean }) {
  if (!(await cookies()).getAll().some(cookie => cookie.name.startsWith("sb-"))) redirect("/login");
  // One session check (it used to be two in a row), then the draft and the site address together.
  const name = displayName();
  let opened;
  try { opened = await openOwnPortfolioSite(); }
  catch {
    return <AppShell pageTitle="CV & Portfolio" privateAccount>
      <div className="empty-state"><h1>The builder is temporarily unavailable.</h1><p>We could not confirm your session. Try again.</p><Link href="/documents" className="button primary">Try again</Link></div>
    </AppShell>;
  }
  if (!opened.signedIn) redirect("/login");
  // A failed read keeps the builder usable as a local sandbox; saving is then disabled.
  const site = opened.site;
  const origin = await publicOrigin();
  return <AppShell pageTitle="CV & Portfolio" privateAccount displayName={await name} contentClassName="document-workspace">
    <SuppliedDocumentBuilder initial={site} origin={origin} fromProfile={opened.fromProfile} make={make} />
  </AppShell>;
}
