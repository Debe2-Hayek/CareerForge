import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { GraduationSimulator } from "@/components/graduation-simulator";
import type { Course, DegreePlan } from "@/lib/academic/model";
import { academicStore } from "@/lib/academic/server";
import { termAt } from "@/lib/academic/simulate";
import { loadLearningAccount } from "@/lib/learning/page-data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Graduation simulator - CareerForge", robots: { index: false, follow: false } };

export default async function Page() {
  const account = await loadLearningAccount();
  const unavailable = <AppShell pageTitle="Graduation simulator" privateAccount><div className="empty-state"><h1>The Graduation simulator is temporarily unavailable.</h1><p>We could not load your courses.</p><Link href="/graduation-simulator" className="button primary">Try again</Link></div></AppShell>;
  if (account.status !== "ready") return unavailable;
  let plan: (DegreePlan & { revision: string }) | null, courses: Course[];
  try { const store = academicStore(account.client, account.userId); [plan, courses] = await Promise.all([store.plan(), store.courses()]); } catch { return unavailable; }
  return <AppShell pageTitle="Graduation simulator" privateAccount displayName={account.profile.name}>
    <div className="account-content">
      <div className="page-heading"><div><p className="eyebrow">Graduation simulator</p><h1>When will you graduate<span>?</span></h1><p>Try what happens if you fail a course or take it later. Your real plan does not change.</p></div></div>
      <GraduationSimulator plan={plan} courses={courses} now={termAt(new Date())} />
    </div>
  </AppShell>;
}
