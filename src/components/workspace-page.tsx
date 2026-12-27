import { AppShell } from "./app-shell";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { profileFromRow } from "@/lib/account/schemas";
import { readCheckableSkills } from "@/lib/skill-checks";
import { CareerWorkspace } from "./career-workspace";
import { readStepDates } from "@/lib/application-insights/server";
import { trackerAccess } from "@/lib/tracker/server";
import { readClaimsOverview } from "@/lib/claims/server";
import { trustSummary } from "@/lib/claims/model";
import { profileStrength } from "@/lib/profile-strength";
import { journey, type Journey } from "@/lib/journey";
import { sky, type Sky } from "@/lib/constellation";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AccountProfile } from "@/lib/account/schemas";
import { readMatcher, searchJobs } from "@/lib/jobs/search-server";

/** "Your path" for the Overview. An addition: if anything fails, the Overview opens without it. */
async function readJourney(client: SupabaseClient, userId: string, profile: AccountProfile, applications: { status: string }[]): Promise<{ path: Journey; sky: Sky } | null> {
  try {
    const [items, paths] = await Promise.all([
      readClaimsOverview(client, userId, profile.skills),
      client.from("learning_enrollments").select("course_id", { count: "exact", head: true }).eq("user_id", userId)
    ]);
    const summary = trustSummary(items);
    const proofSent = items.filter(item => item.evidenceCount > 0 || item.linkCount > 0).length;
    const strength = profileStrength(profile, {
      education: items.filter(item => item.kind === "degree").length,
      experience: items.filter(item => item.kind === "employment").length,
      claims: { proofSent, confirmed: summary.confirmed }
    });
    const path = journey({ strength: strength.steps, proofSent, confirmed: summary.confirmed, learningPaths: paths.count ?? 0,
      applied: applications.filter(entry => entry.status !== "Saved").length, tracked: applications.length });
    return { path, sky: sky(items, strength.percent) };
  } catch { return null; }
}

/** The job list without an account. Remotive's terms forbid asking for one before showing its jobs. */
async function PublicJobs() {
  const page = await createClient().then(client => searchJobs(client, {}, null)).catch(() => null);
  if (page) return <CareerWorkspace view="jobs" guest={page} />;
  return <AppShell pageTitle="Find opportunities"><div className="empty-state"><h1>The job list is temporarily unavailable.</h1><p>Please try again in a moment.</p><Link href="/jobs" className="button primary">Try again</Link><Link href="/login" className="text-button">Sign in</Link></div></AppShell>;
}

export async function WorkspacePage({ view }: { view: "overview" | "jobs" | "applications" }) {
  const cookieStore = await cookies();
  // Guests need neither a database connection nor sample data in an account.
  const visitor = !cookieStore.getAll().some(cookie => cookie.name.startsWith("sb-"));
  if (visitor && view !== "jobs") {
    redirect("/login");
  }
  if (visitor) return <PublicJobs />;
  let account;
  let anonymous = false;
  try {
    const client = await createClient();
    const { data: { user }, error } = await client.auth.getUser();
    if (error || !user) { anonymous = true; throw new Error("Session unavailable"); }
    const { data, error: profileError } = await client.from("profiles")
      .select("full_name,headline,location,bio,education_summary,project_summary,self_reported_skills")
      .eq("id", user.id).single();
    if (profileError || !data) throw new Error("Profile unavailable");
    const tracker = trackerAccess(client, user.id);
    const profile = profileFromRow(data);
    // Only the pages that show jobs search for them: the best page of matches, not the whole catalogue.
    const matching = view === "jobs" || view === "overview" ? readMatcher(client, user.id).then(async matcher => ({ seeker: matcher.seeker, page: await searchJobs(client, {}, matcher, view === "overview" ? 6 : undefined) })) : null;
    matching?.catch(() => {}); // Awaited below; this only stops an early failure from being reported twice.
    const applications = await tracker.list();
    // The journey needs the applications; it loads while the jobs are still arriving.
    const [found, guide, checks, dates] = await Promise.all([matching, view === "overview" ? readJourney(client, user.id, profile, applications) : null, view === "jobs" || view === "applications" ? readCheckableSkills(client) : [],
      // An addition: without the history, the day of the last change is used.
      view === "applications" ? readStepDates(client, user.id, applications).catch(() => ({})) : {}]);
    account = { id: user.id, profile, tracker: { jobs: found?.page.jobs ?? [], applications }, search: found?.page, seeker: found?.seeker, journey: guide?.path ?? null, sky: guide?.sky ?? null, checks, dates };
  } catch {
    if (anonymous) {
      if (view === "jobs") return <PublicJobs />;
      redirect("/login");
    }
    return <AppShell pageTitle="" privateAccount><div className="empty-state"><h1>Your workspace is temporarily unavailable.</h1><p>We could not load your account, profile or opportunities. Please try again or sign in again.</p><Link href={view === "overview" ? "/dashboard" : `/${view}`} className="button primary">Try again</Link><Link href="/login" className="text-button">Sign in</Link></div></AppShell>;
  }
  return <CareerWorkspace key={`${account.id}:${view}`} view={view} account={account} />;
}
