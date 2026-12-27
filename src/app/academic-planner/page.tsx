import Link from "next/link";
import { AcademicPlanner, PlanForm } from "@/components/academic-planner";
import { AppShell } from "@/components/app-shell";
import { readPlanner, type Planner } from "@/lib/academic/server";
import { loadLearningAccount } from "@/lib/learning/page-data";
import { historyAccess } from "@/lib/profile-history-server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Academic planner - CareerForge", robots: { index: false, follow: false } };

export default async function Page() {
  const account = await loadLearningAccount();
  const unavailable = <AppShell pageTitle="Academic planner" privateAccount><div className="empty-state"><h1>The Academic planner is temporarily unavailable.</h1><p>We could not load your courses.</p><Link href="/academic-planner" className="button primary">Try again</Link></div></AppShell>;
  if (account.status !== "ready") return unavailable;
  let planner: Planner | null;
  try { planner = await readPlanner(account.client, account.userId, account.profile, account.snapshot); } catch { return unavailable; }
  // A new plan starts from the degree already on the profile, when there is one.
  const education = planner ? [] : await historyAccess(account.client, account.userId).readAll().then(history => history.education, () => []);
  const degree = education.find(item => item.isCurrent) ?? education[0];
  return <AppShell pageTitle="Academic planner" privateAccount displayName={account.profile.name}>
    <div className="account-content">
      <div className="page-heading"><div><p className="eyebrow">Academic planner</p><h1>{planner ? <>Your way to the degree<span>.</span></> : <>Plan your degree<span>.</span></>}</h1><p>{planner ? `${planner.plan.program}${planner.plan.institution ? `, ${planner.plan.institution}` : ""}` : "Your courses, credits and grades in one place, and which course helps your career most."}</p></div></div>
      {planner ? <AcademicPlanner {...planner} /> : <PlanForm start={{ program: degree?.degree ?? "", institution: degree?.institution ?? "" }} />}
    </div>
  </AppShell>;
}
