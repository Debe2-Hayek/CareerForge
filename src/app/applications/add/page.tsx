import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AddJob } from "@/components/add-job";
import { AppShell } from "@/components/app-shell";
import { signedInClient } from "@/lib/cv-analysis/server";
import { ownJobId } from "@/lib/jobs/own";
import { readOwnJob } from "@/lib/jobs/own-server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Add a job - CareerForge", robots: { index: false, follow: false } };

/** A new job, or with ?edit= one the student added before. */
export default async function Page({ searchParams }: { searchParams: Promise<{ edit?: string | string[] }> }) {
  if (!(await cookies()).getAll().some(cookie => cookie.name.startsWith("sb-"))) redirect("/login");
  const session = await signedInClient();
  if (!session) redirect("/login");
  const id = ownJobId.safeParse((await searchParams).edit);
  const [job, profile] = await Promise.all([id.success ? readOwnJob(session.client, session.userId, id.data) : null, session.client.from("profiles").select("full_name").eq("id", session.userId).single()]);
  if (id.success && !job) redirect("/applications");
  return <AppShell pageTitle="Applications" privateAccount displayName={profile.data?.full_name ?? ""}><div className="account-content"><AddJob key={id.data ?? "new"} {...(id.success && job ? { saved: { id: id.data, job } } : {})} /></div></AppShell>;
}
