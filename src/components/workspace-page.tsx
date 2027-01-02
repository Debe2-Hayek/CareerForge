import { AppShell } from "./app-shell";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { profileFromRow } from "@/lib/account/schemas";
import { readCheckableSkills } from "@/lib/skill-checks";
import { CareerWorkspace } from "./career-workspace";
import { readJobsNews, readStepDates } from "@/lib/application-insights/server";
import { trackerAccess } from "@/lib/tracker/server";
import { readWritten } from "@/lib/application-agent/server";
import { readHistory, readRules } from "@/lib/application-agent/sending-server";
import { readJourney } from "@/lib/journey-server";
import { firstJobs, readMatcher, searchJobs } from "@/lib/jobs/search-server";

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
    const matching = view === "jobs" || view === "overview" ? readMatcher(client, user.id).then(async matcher => ({ seeker: matcher.seeker, ...await firstJobs(client, matcher, view === "overview" ? 6 : undefined) })) : null;
    matching?.catch(() => {}); // Awaited below; this only stops an early failure from being reported twice.
    const applications = await tracker.list();
    // The journey needs the applications; it loads while the jobs are still arriving.
    const [found, guide, checks, news, extras] = await Promise.all([matching, view === "overview" ? readJourney(client, user.id, profile, applications) : null, view === "jobs" ? readCheckableSkills(client) : [],
      // An addition: without the history, the day of the last change is used.
      view === "applications" ? readJobsNews(client, user.id, applications).catch(() => readStepDates(client, user.id, applications).then(dates => ({ dates, week: null }))).catch(() => null) : null,
      // The jobs are shown even when what is written for them cannot be read.
      view === "applications" ? Promise.all([readWritten(client), readRules(client), readHistory(client)]).then(([written, rules, history]) => ({ written, rules, history })).catch(() => null) : null]);
    account = { id: user.id, profile, tracker: { jobs: found?.page.jobs ?? [], applications }, search: found?.page, late: found?.late, seeker: found?.seeker, journey: guide?.path ?? null, sky: guide?.sky ?? null, checks, dates: news?.dates ?? {}, week: news?.week ?? null, extras };
  } catch {
    if (anonymous) {
      if (view === "jobs") return <PublicJobs />;
      redirect("/login");
    }
    return <AppShell pageTitle="" privateAccount><div className="empty-state"><h1>Your workspace is temporarily unavailable.</h1><p>We could not load your account, profile or opportunities. Please try again or sign in again.</p><Link href={view === "overview" ? "/dashboard" : `/${view}`} className="button primary">Try again</Link><Link href="/login" className="text-button">Sign in</Link></div></AppShell>;
  }
  return <CareerWorkspace key={`${account.id}:${view}`} view={view} account={account} />;
}
