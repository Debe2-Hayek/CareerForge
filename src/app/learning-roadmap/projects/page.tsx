import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { ProjectsPage } from "@/components/roadmaps/library-pages";
import { loadLearningAccount } from "@/lib/learning/page-data";
import { readProjectPicks } from "@/lib/project-ideas/server";
import { readTaxonomy } from "@/lib/taxonomy/server";
import { readLibraryQuery } from "@/lib/roadmaps/library-query";

export const metadata = { title: "Projects - CareerForge", robots: { index: false, follow: false } };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const account = await loadLearningAccount();
  if (account.status !== "ready") {
    return <AppShell pageTitle="Learning roadmap" privateAccount><div className="empty-state"><h1>Projects are temporarily unavailable.</h1><p>We could not confirm your account.</p><Link href="/learning-roadmap/projects" className="button primary">Try again</Link></div></AppShell>;
  }
  const search = readLibraryQuery(await searchParams);
  // Personal picks lead the first page only; a search or filter goes straight to its results.
  const browsing = Boolean(search.q || search.level || search.area || search.type || search.page);
  const picks = browsing ? undefined : await readProjectPicks(account, search.career).catch(() => null);
  return <AppShell pageTitle="Learning roadmap" privateAccount displayName={account.profile.name}>
    <ProjectsPage search={search} picks={picks} courseCount={(await readTaxonomy(account.client).catch(() => null))?.courses.length} />
  </AppShell>;
}
